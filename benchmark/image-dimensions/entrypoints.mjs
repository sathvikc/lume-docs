import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as pause } from 'node:timers/promises';

const [work, installed] = process.argv.slice(2).map(path => resolve(path));
const { serve } = await import(pathToFileURL(resolve(installed,'node_modules/lume-docs/src/index.js')));
const cli = resolve(installed,'node_modules/.bin/lume-docs');
const frozen = JSON.parse(await readFile(resolve(work,'sources.json')));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const receipts = [];

async function until(check) {
  const deadline = performance.now() + 15000;
  while (performance.now() < deadline) {
    const result = await check();
    if (result) return result;
    await pause(50);
  }
  throw new Error('Timed out awaiting preview');
}
async function start(cwd, env, command, flags = []) {
  const probe = createServer();
  probe.listen(0,'127.0.0.1');
  await once(probe,'listening');
  const {port} = probe.address();
  await new Promise(resolve => probe.close(resolve));
  const child = spawn(cli,[command,String(port),...flags],{cwd,env,stdio:['ignore','pipe','pipe']});
  let log = '';
  for (const stream of [child.stdout,child.stderr]) stream.on('data', bytes => { log += bytes; });
  const closed = once(child,'exit');
  async function close() { child.kill('SIGTERM'); await closed; }
  try {
    await until(() => { assert.equal(child.exitCode,null,log); return /(?:Preview|Serve): http:/.test(log); });
    return { url:'http://127.0.0.1:' + port, close, log:() => log };
  } catch (error) {
    await close();
    throw error;
  }
}
async function get(url, method = 'GET') {
  const response = await fetch(url,{method});
  return { status:response.status, bytes:Buffer.from(await response.arrayBuffer()),
    revision:response.headers.get('x-lume-preview-revision'), type:response.headers.get('content-type') };
}

for (const [subject,{route,files}] of Object.entries(frozen)) for (const base of ['/','/project/']) {
  const cwd = resolve(work,subject);
  const env = {...process.env, PROBE_BASE:base,PROBE_CSS:'',PROBE_RTL:'',PROBE_OUT:'out-entrypoints'};
  const check = execFileSync(cli,['check'],{cwd,env}).toString().trim();
  const built = execFileSync(cli,['build'],{cwd,env}).toString().trim();
  const out = resolve(cwd,env.PROBE_OUT);
  const paths = (await readdir(out,{recursive:true,withFileTypes:true})).filter(file => file.isFile() && !file.name.startsWith('.'));
  const receipt = {subject,base,check,built,responses:[],watch:{}};
  const close = [];
  try {
    const preview = await start(cwd,env,'preview');
    close.push(preview.close);
    const dynamic = await start(cwd,env,'serve');
    close.push(dynamic.close);
    const {default:config} = await import(pathToFileURL(resolve(cwd,'lume.config.mjs')));
    const prerendered = await serve({...config,base},cwd,{port:0,prerender:[route]});
    close.push(prerendered.close);
    for (const f of paths) {
      const sub = resolve(f.parentPath,f.name).slice(out.length + 1);
      const path = base + sub.replace(/index\.html$/,'');
      const expected = await readFile(resolve(out,sub));
      const checks = {};
      for (const [mode,handle] of Object.entries({preview,dynamic,prerendered})) {
        const url = new URL(handle.url).origin + path;
        const response = await get(url);
        const head = await get(url,'HEAD');
        assert.equal(response.status, sub === '404.html' && mode !== 'preview' ? 404 : 200, url);
        assert.deepEqual(response.bytes,expected,url);
        assert.equal(head.status,response.status,url);
        assert.equal(head.bytes.length,0,url);
        checks[mode] = [response.status,head.status,response.type];
      }
      assert.equal(receipt.responses.some(row => row.path === path),false);
      receipt.responses.push({path,bytes:expected.length,sha256:hash(expected),checks});
    }
    const watch = await start(cwd,env,'preview',['--watch']);
    close.push(watch.close);
    const watchRoute = watch.url + base + route.slice(1);
    const [readme] = Object.keys(files);
    const asset = Object.keys(files).find(path => path.endsWith('.png'));
    const replacement = Object.keys(files).find(path => path.endsWith('.png') && path !== asset);
    const imageUrl = watch.url + base + asset;
    const original = await get(watchRoute);
    assert.equal(original.status,200);
    assert(original.revision);
    const originalImage = await get(imageUrl);
    assert.equal(hash(originalImage.bytes),files[asset].sha256);
    const markdown = resolve(cwd,'docs',readme);
    const originalMarkdown = await readFile(markdown);
    const imageFile = resolve(cwd,'docs',asset);
    try {
      const editAt = performance.now();
      await writeFile(imageFile,await readFile(resolve(cwd,'docs',replacement)));
      const editedImage = await until(async () => {
        const response = await get(imageUrl);
        return hash(response.bytes) === files[replacement].sha256 && response;
      });
      receipt.watch.editMs = performance.now() - editAt;
      const editedPage = await get(watchRoute);
      assert.notEqual(editedPage.revision,original.revision);
      await writeFile(markdown,Buffer.concat([originalMarkdown,Buffer.from('\n\n![Image diagnostic](missing.png)\n')]));
      await until(() => watch.log().includes('Preview rebuild failed:'));
      const afterFailure = await get(imageUrl);
      assert.deepEqual(afterFailure,editedImage);
      const page = await get(watchRoute);
      assert.equal(page.status,200);
      assert.deepEqual(page,editedPage);
      assert(!page.bytes.includes('Image diagnostic'));
      receipt.watch.lastGood = { page:hash(page.bytes), image:hash(afterFailure.bytes), revision:page.revision,
        diagnostic:watch.log().split('\n').find(line => line.startsWith('Preview rebuild failed:')) };
    } finally {
      await writeFile(markdown,originalMarkdown);
      await writeFile(imageFile,originalImage.bytes);
    }
    const restored = await until(async () => {
      const response = await get(imageUrl);
      return hash(response.bytes) === files[asset].sha256 && response;
    });
    const restoredPage = await get(watchRoute);
    assert(!restoredPage.bytes.includes('Image diagnostic'));
    assert.notEqual(restoredPage.revision,receipt.watch.lastGood.revision);
    receipt.watch.restored = { revision:restoredPage.revision, image:hash(restored.bytes) };
    receipts.push(receipt);
  } finally {
    await Promise.all(close.map(fn => fn()));
  }
}
await writeFile(resolve(work,'entrypoints.json'),JSON.stringify(receipts,null,2)+'\n');
