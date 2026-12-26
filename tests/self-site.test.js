import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { build, check } from '../src/index.js';
import config from '../lume.config.mjs';
import counter from '../site/counter.mjs';
import starter from '../site/sample-config.mjs';

const checkout=fileURLToPath(new URL('../',import.meta.url));
const expected=[
  '/', '/guide/install/', '/guide/writing/', '/guide/preview/',
  '/examples/', '/examples/counter/', '/reference/', '/guide/navigation/',
  '/guide/theme/', '/guide/search/', '/guide/versions/', '/guide/migration/',
  '/reference/cli/', '/reference/api/', '/reference/security/', '/faq/', '/release-notes/'
];
async function files(dir){
  const result=[];
  for(const name of (await readdir(dir)).sort()){
    const full=path.join(dir,name);
    if((await stat(full)).isDirectory())for(const child of await files(full))result.push(name+'/'+child);
    else result.push(name);
  }
  return result;
}

test('self-hosted site checks, builds, and links actual content at root and project subpath',async t=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'lume-self-site-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await cp(path.join(checkout,'content'),path.join(root,'content'),{recursive:true});
  await cp(path.join(checkout,'site'),path.join(root,'site'),{recursive:true});
  await cp(path.join(checkout,'vendor','lume-js'),path.join(root,'vendor','lume-js'),{recursive:true});
  for(const base of ['/','/lume-docs/']){
    const cfg={...config,base,siteUrl:undefined,sitemap:false};
    assert.equal((await check(cfg,root)).pages,expected.length);
    assert.deepEqual((await readdir(root)).sort(),['content','site','vendor',...((base==='/'?[]:['dist-docs']))].sort());
    const report=await build(cfg,root);
    assert.equal(report.pages,expected.length);
    const out=path.join(root,'dist-docs');
    const read=name=>readFile(path.join(out,name),'utf8');
    const manifest=JSON.parse(await read('manifest.json'));
    assert.deepEqual(manifest.map(p=>p.route),expected);
    assert.ok(manifest.every(p=>p.title&&p.description));
    assert.equal((await files(out)).some(n=>n.startsWith('docs/design/')),false);
    const html=new Map();
    for(const route of expected){
      const file=route.slice(1)+'index.html';
      const document=await read(file);
      html.set(file,document);
      assert.equal((document.match(/<h1(?: | >|>)/g)??[]).length,1);
      assert.match(document,/Skip to content/);
      assert.match(document,/aria-label="Documentation"/);
      assert.match(document,/aria-label="Page links"/);
      assert.ok(!document.includes('<script'),route+' ordinary reading page has a host script');
      const basePrefix=base.slice(0,-1);
      assert.ok(document.includes('href="'+basePrefix+'/_search/"'),route);
    }
    for(const file of ['_search/index.html','404.html'])html.set(file,await read(file));
    const ids=new Map([...html].map(([file,s])=>[file,new Set([...s.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]))]));
    for(const [file,h] of html){
      for(const [,url] of h.matchAll(/\b(?:href|src)="([^"]+)"/g)){
        if(url.startsWith('https:')||url.startsWith('http:')||url.startsWith('mailto:'))continue;
        if(url.startsWith('#')){
          assert.ok(ids.get(file).has(decodeURIComponent(url.slice(1))),file+': '+url);
          continue;
        }
        assert.ok(url.startsWith(base),file+': '+url);
        const [local,fragment]=url.slice(base.length).split('#');
        const dest=local===''||local.endsWith('/')?local+'index.html':local;
        assert.ok((await stat(path.join(out,dest))).isFile(),file+': '+url);
        if(fragment)assert.ok(ids.get(dest)?.has(decodeURIComponent(fragment)),file+': '+url);
      }
    }
    const home=html.get('index.html');
    assert.match(home,/class="home-page"/);
    assert.match(home,/class="home-features"/);
    assert.match(home,/Documentation from Markdown/);
    const search=html.get('_search/index.html');
    assert.match(search,/data-body=/);
    assert.match(search,/Browse the full list below/);
    assert.match(search,/search-controls" hidden/);
    assert.match(search,/_lume\/search-body\.js/);
    assert.doesNotMatch(search,/<link rel="canonical"/);
    assert.ok(!(await files(out)).includes("sitemap.xml"));
    const starterSource=await readFile(path.join(root,'site/sample-config.mjs'),'utf8');
    assert.ok(html.get('examples/index.html').includes('<code class="language-js">'+starterSource+'</code>'));
    const demo=html.get('examples/counter/index.html');
    const hash=createHash('sha256').update(counter.script).digest('base64');
    assert.match(demo,/sandbox="allow-scripts"/);
    assert.match(demo,/title="Counter with increment and reset"/);
    assert.ok(demo.includes('sha256-'+hash));
    assert.ok(demo.includes('&lt;script&gt;'));
    for(const name of ['site/counter.mjs','site/sample-config.mjs','vendor/lume-js/lume.global.js','vendor/lume-js/LICENSE']){
      assert.deepEqual(await readFile(path.join(out,'_downloads',name,'source.txt')),await readFile(path.join(root,name)));
    }
    const before=await read('index.html');
    await build(cfg,root);
    assert.equal(await read('index.html'),before);
  }
});

test('downloadable starter builds and counter uses the exact Lume.js runtime and declared bindings',async t=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'lume-starter-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const { mkdir,writeFile }=await import('node:fs/promises');
  await mkdir(path.join(root,'docs'));
  await writeFile(path.join(root,'docs/index.md'),'# My package\n\n## Usage\n\nStart here.');
  assert.equal((await check(starter,root)).pages,1);
  await build(starter,root);
  assert.match(await readFile(path.join(root,'dist-docs/index.html'),'utf8'),/My package/);
  assert.match(await readFile(path.join(root,'dist-docs/_search/index.html'),'utf8'),/Usage/);
  const runtime=await readFile(path.join(checkout,'vendor/lume-js/lume.global.js'),'utf8');
  assert.ok(counter.script.startsWith(runtime+'\n'));
  assert.match(counter.markup,/data-bind="count"/);
  assert.match(counter.markup,/data-onclick="increment"/);
  assert.match(counter.markup,/data-onclick="reset"/);
  assert.match(counter.script.slice(runtime.length),/Lume\.state/);
  assert.match(counter.script.slice(runtime.length),/Lume\.bindDom/);
});
