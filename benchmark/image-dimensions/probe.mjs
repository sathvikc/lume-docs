import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { performance } from 'node:perf_hooks';
import { setTimeout as pause } from 'node:timers/promises';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';
import { pathToFileURL } from 'node:url';

const [work, installed] = process.argv.slice(2,4).map(path => resolve(path));
const target = process.argv[4];
const { chromium } = await import(pathToFileURL(process.env.LUME_PLAYWRIGHT));
const sources = JSON.parse(await readFile(resolve(work, 'sources.json')));
const browser = await chromium.launch({ executablePath: process.env.LUME_CHROMIUM });
const bases = ['/', '/project/'];
const variants = ['default', 'print-recipe', 'author-css', 'native', 'png-only'];
const trials = [];
const costs = [];
const sizes = {};
const builds = [];
const gzip = bytes => gzipSync(bytes, { level: 6 });
const brotli = bytes => brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } });
const measure = bytes => ({ raw: bytes.length, gzip: gzip(bytes).length, brotli: brotli(bytes).length });
const served = new Map();
const gates = new Map();
const printRecipe = selector => `@media print { article img[src*="${selector}"] { max-height: 200mm; width: auto; height: auto; break-inside: avoid-page; } }\n`;

async function build(subject, base, variant, rtl = false) {
  const cwd = resolve(work, subject);
  const out = 'out-' + (base === '/' ? 'root' : 'project') + '-' + (rtl ? 'rtl-' : '') + variant;
  const time = performance.now();
  const css = ['author-css', 'print-recipe'].includes(variant) ? variant + '.css' : '';
  const stdout = execFileSync(resolve(installed, 'node_modules/.bin/lume-docs'), ['build'], {
    cwd, env: { ...process.env, PROBE_BASE: base, PROBE_OUT: out, PROBE_RTL: rtl ? '1' : '', PROBE_CSS: css }
  }).toString().trim();
  builds.push({subject, base, variant, rtl, elapsedMs: performance.now() - time, stdout});
  return resolve(cwd, out);
}

const types = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', png: 'image/png', gif: 'image/gif' };
const server = createServer(async (req, res) => {
  const run = gates.get(req.headers['x-probe']);
  if (!run) { res.writeHead(404).end(); return; }
  const path = new URL(req.url, 'http://localhost').pathname;
  const item = served.get(run.tree)?.get(path);
  if (!item) { res.writeHead(404).end(); return; }
  if (item.raster) {
    run.requested.push(path);
    await run.hold;
  }
  res.writeHead(200, { 'Content-Type': item.type, 'Content-Length': item.payload.length, 'Cache-Control': 'no-store',
    ...(item.compressed ? {'Content-Encoding':'gzip'} : {}) });
  res.end(item.payload);
  run.bytes.push({path, body: item.payload.length, encoding: item.compressed ? 'gzip' : 'identity'});
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;

async function materialize(subject, base, variant, tree, file) {
  const key = tree + '/' + variant;
  const entries = new Map();
  for (const path of await readdir(tree, {recursive: true, withFileTypes: true})) {
    if (!path.isFile()) continue;
    const keyPath = join(path.parentPath, path.name).slice(tree.length + 1);
    const ext = path.name.split('.').at(-1);
    if (!(ext in types)) continue;
    let bytes = await readFile(join(tree, keyPath));
    if (['png','gif'].includes(ext)) {
      assert.equal(createHash('sha256').update(bytes).digest('hex'), sources[subject].files[keyPath].sha256);
    }
    if (keyPath === file && ['native','png-only'].includes(variant)) {
      let added = 0;
      bytes = Buffer.from(bytes.toString().replace(/<img src="([^"]+)"[^>]*>/g, (tag, src) => {
        if (variant === 'png-only' && !src.endsWith('.png')) return tag;
        assert(!/\s(?:width|height)=/.test(tag));
        const [w,h] = sizes[subject]['/' + src.slice(base.length)];
        added++;
        return tag.slice(0,-1) + ` width="${w}" height="${h}">`;
      }));
      assert.equal(added, Object.keys(sizes[subject]).length - (variant === 'png-only' && subject === 'cost' ? 1 : 0));
    }
    const compressed = ['html','css'].includes(ext);
    const publicPath = base + keyPath.replace(/index\.html$/, '');
    entries.set(publicPath, {payload: compressed ? gzip(bytes) : bytes, compressed, raster: !compressed, type: types[ext]});
    if (keyPath === file || ext === 'css') costs.push({subject, base, variant, path: publicPath, ...measure(bytes)});
  }
  served.set(key, entries);
  return key;
}

let serial = 0;
function open(tree, {width, js = true, immediate = false}) {
  const id = String(++serial);
  const run = {tree, requested:[], bytes:[]};
  run.hold = new Promise(release => { run.release = release; });
  if (immediate) run.release();
  gates.set(id, run);
  return browser.newContext({ viewport: { width, height: 900 }, javaScriptEnabled: js,
    extraHTTPHeaders: {'x-probe':id} }).then(async context => ({context, page: await context.newPage(), run, id}));
}

async function until(check) {
  const deadline = performance.now() + 10000;
  while (performance.now() < deadline) {
    if (await check()) return;
    await pause(25);
  }
  throw new Error('Timed out awaiting stylesheet or initial paint');
}
const frames = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const settled = page => page.evaluate(() => Promise.all([...document.querySelectorAll('article img')].map(img => img.decode())));
const naturalSizes = page => page.locator('article img').evaluateAll(images =>
  Object.fromEntries(images.map(img => [new URL(img.src).pathname, [img.naturalWidth,img.naturalHeight]])));

const snap = page => page.evaluate(() => {
  const box = (node, offset = 0) => {
    const {x,y,width,height} = node.getBoundingClientRect();
    return [x,y+offset,width,height];
  };
  return {
    dir: getComputedStyle(document.documentElement).direction,
    scroll: [scrollX,scrollY], overflow: document.documentElement.scrollWidth - innerWidth,
    images: [...document.querySelectorAll('article img')].map(img => ({
      src: img.getAttribute('src'), alt: img.alt, complete: img.complete, natural: [img.naturalWidth,img.naturalHeight],
      attrs: [img.getAttribute('width'),img.getAttribute('height')], rect: box(img,scrollY), cssRatio: getComputedStyle(img).aspectRatio
    })),
    content: [...document.querySelectorAll('article h1, article h2, article h3, article p, article table')]
      .filter(node => node.matches('table') || node.textContent.trim())
      .map(node => [node.id || node.tagName, box(node,scrollY)])
  };
});

function sessionWindow(entries) {
  let max = 0, sum = 0, start = 0, latest = 0;
  for (const {time,value,recent} of entries) {
    if (recent) continue;
    if (time - start >= 5000 || time - latest >= 1000) { start = time; sum = 0; }
    latest = time;
    sum += value;
    max = Math.max(max,sum);
  }
  return max;
}
async function test(subject, base, variant, tree, width, at, rep, js = true, rtl = false) {
  const source = sources[subject];
  const {context,page,run,id} = await open(tree,{width,js});
  try {
    await page.goto(origin + base + source.route.slice(1), {waitUntil:'domcontentloaded'});
    await until(() => page.evaluate(() => [...document.querySelectorAll('link[rel=stylesheet]')].every(link => link.sheet) && document.querySelector('article img') !== null));
    if (at === 'section') await page.evaluate(anchor => document.getElementById(anchor).scrollIntoView(), source.section);
    if (js) await frames(page);
    else await page.waitForTimeout(80);
    if (js) await page.evaluate(() => {
      window.shifts = [];
      window.shiftObserver = new PerformanceObserver(list => {
        const rect = ({x,y,width,height}) => [x,y,width,height];
        for (const entry of list.getEntries()) window.shifts.push({ time:entry.startTime, value:entry.value,
          recent:entry.hadRecentInput, sources:entry.sources.map(({node,previousRect,currentRect}) =>
            [node?.nodeName,node?.id ?? null,rect(previousRect),rect(currentRect)]) });
      });
      window.shiftObserver.observe({type:'layout-shift'});
    });
    const pre = await snap(page);
    assert(pre.images.every(img => !img.complete && !img.natural[0]));
    await page.waitForTimeout(350);
    const heldRequests = [...run.requested];
    assert(heldRequests.length > 0 && heldRequests.length <= pre.images.length);
    run.release();
    await settled(page);
    if (js) await frames(page);
    await page.waitForTimeout(100);
    const post = await snap(page);
    const entries = js ? await page.evaluate(() => window.shifts) : [];
    const print = rep === 1 && at === 'top' ? await (async () => {
      await page.emulateMedia({media:'print'});
      if (js) await frames(page);
      return snap(page);
    })() : undefined;
    const normal = post.images.map(({src}) => '/' + src.slice(base.length));
    assert.deepEqual(post.images.map(img => img.natural), normal.map(src => sizes[subject][src]));
    assert.equal(run.requested.length, pre.images.length);
    return {subject,base,variant,width,at,rep,js,rtl,pre,post,entries,print,heldRequests,cls:sessionWindow(entries), requests:run.bytes};
  } finally {
    run.release();
    await context.close();
    gates.delete(id);
  }
}

try {
  for (const subject of target ? [target] : Object.keys(sources)) {
    const {route, selector} = sources[subject];
    const file = route.slice(1) + 'index.html';
    const baseline = await build(subject,'/','default');
    const tree = await materialize(subject,'/','default',baseline,file);
    const {context,page,id} = await open(tree,{width:1280,immediate:true});
    await page.goto(origin + route,{waitUntil:'load'});
    await settled(page);
    sizes[subject] = await naturalSizes(page);
    await context.close();
    gates.delete(id);
    const css = Object.entries(sizes[subject]).map(([src,[w,h]]) =>
      `article img[src$="${src}"] { width: ${w}px; height: auto; aspect-ratio: auto ${w} / ${h}; }`).join('\n') + '\n';
    await writeFile(resolve(work,subject,'author-css.css'),css);
    await writeFile(resolve(work,subject,'print-recipe.css'),printRecipe(selector));
    for (const base of bases) {
      const trees = {};
      for (const variant of variants) {
        const root = ['native','png-only'].includes(variant) ? trees.default.root : await build(subject,base,variant);
        trees[variant] = {root, tree:await materialize(subject,base,variant,root,file)};
      }
      const cases = [];
      for (const width of [320,1280]) for (const at of ['top','section']) for (let rep=1;rep<=3;rep++) {
        for (const variant of variants) cases.push([subject,base,variant,trees[variant].tree,width,at,rep]);
      }
      if (base === '/project/') {
        const rtl = await build(subject,base,'default',true);
        for (const variant of ['default','native','png-only']) {
          const rtlTree = await materialize(subject,base,variant,rtl,file);
          cases.push([subject,base,variant,rtlTree,320,'section',1,false,true]);
        }
      }
      for (let i=0;i<cases.length;i+=4) {
        trials.push(...await Promise.all(cases.slice(i,i+4).map(args => test(...args))));
        if (i%16===0) console.log(subject,base,trials.length,'measurements');
      }
      console.log(subject,base,trials.length,'measurements');
    }
  }
} finally {
  await browser.close();
  server.close();
  await writeFile(resolve(work,target ? target + '-receipts.json' : 'receipts.json'),JSON.stringify({browser:browser.version(),node:process.version,sizes,costs,builds,trials},null,2)+'\n');
}
