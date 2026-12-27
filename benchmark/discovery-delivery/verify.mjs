// Exact public discovery metadata across static and loopback serving modes.
import assert from'node:assert/strict';import{cp,mkdir,readdir,readFile,writeFile,symlink}from'node:fs/promises';import{createHash}from'node:crypto';import{spawnSync,spawn}from'node:child_process';import{createServer}from'node:net';import{pathToFileURL}from'node:url';import path from'node:path';
const [own,ssr,work,pkg,pw,chrome]=process.argv.slice(2).map(p=>path.resolve(p));const {serve}=await import(pathToFileURL(path.join(pkg,'src/index.js')));const {chromium}=await import(pathToFileURL(pw)),browser=await chromium.launch({executablePath:chrome,chromiumSandbox:true});
const hash=b=>createHash('sha256').update(b).digest('hex'),rows=[];
async function all(dir,rel=''){let map=new Map();for(const e of(await readdir(path.join(dir,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const n=rel+e.name;if(e.isDirectory())for(const [k,b]of await all(dir,n+'/'))map.set(k,b);else map.set(n,await readFile(path.join(dir,n)));}return map;}
function run(dir,base,url,...args){const start=performance.now(),r=spawnSync(process.execPath,[path.join(pkg,'src/cli.js'),...args],{cwd:dir,env:{...process.env,LUME_DOCS_BASE:base,LUME_DOCS_SITE_URL:url},encoding:'utf8',timeout:45000});return{status:r.status,stdout:r.stdout.trim(),stderr:r.stderr.trim(),ms:performance.now()-start};}
const route=(base,f)=>base+(f.endsWith('index.html')?f.slice(0,-10):f);const head=s=>s.slice(s.indexOf('<head>'),s.indexOf('</head>'));const canonical=s=>head(s).match(/<link rel="canonical" href="([^"]+)"/g)?.map(x=>x.split('"')[3])??[];const robots=s=>head(s).includes('name="robots" content="noindex"');
for(const [kind,source,items]of [['own',own,['content','site','vendor/lume-js','lume.config.mjs']],['ssr',ssr,['generated-content','theme.css','lume.config.mjs']]])for(const base of ['/','/'+kind+'/']){
 const dir=path.join(work,kind,base==='/'?'root':'sub');await mkdir(dir,{recursive:true});for(const f of items)await cp(path.join(source,f),path.join(dir,f),{recursive:true});await symlink(path.dirname(pkg),path.join(dir,'node_modules'));
 const url='https://docs.example.invalid:8443'+base;process.env.LUME_DOCS_BASE=base;process.env.LUME_DOCS_SITE_URL=url;
 const cfg=(await import(pathToFileURL(path.join(dir,'lume.config.mjs')))).default;assert.equal(cfg.siteUrl,url);assert.equal(cfg.base,base);const check=run(dir,base,url,'check'),build=run(dir,base,url,'build');assert.equal(check.status,0,check.stderr);assert.equal(build.status,0,build.stderr);
 const out=await all(path.join(dir,'dist-docs')),sitemap=out.get('sitemap.xml').toString(),found=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);assert.equal(new Set(found).size,found.length);
 const pages=[];for(const [f,b]of out)if(f.endsWith('index.html')||f==='404.html'){
  const text=b.toString(),canon=canonical(text),noindex=robots(text);if(!noindex){assert.deepEqual(canon,[new URL(route(base,f),url).href],f);pages.push(canon[0]);}else assert.equal(canon.length,0,f);
 }
 assert.deepEqual(found,[...pages].sort());assert.ok(!out.has('robots.txt'));
 const sourceFiles=[...await all(path.join(dir,cfg.source))].map(([f,b])=>({file:f,sha:hash(b)}));const inventory=[...out].map(([f,b])=>({file:f,bytes:b.length,sha:hash(b)}));
 const modes=[];
 const socket=createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
 const child=spawn(process.execPath,[path.join(pkg,'src/cli.js'),'preview',String(port)],{cwd:dir,env:{...process.env,LUME_DOCS_BASE:base,LUME_DOCS_SITE_URL:url},stdio:['ignore','pipe','pipe']});let output='';child.stdout.on('data',b=>output+=b.toString());
 try{const deadline=Date.now()+15000;while(!output.includes('Preview: ')){assert.ok(Date.now()<deadline,'preview startup timeout');await new Promise(r=>setTimeout(r,25));}const origin='http://127.0.0.1:'+port;let pairs=0;
  for(const [f,b]of out){if(f.startsWith('.')||f==='404.html')continue;const u=origin+route(base,f),r=await fetch(u),h=await fetch(u,{method:'HEAD'});assert.equal(r.status,200);assert.deepEqual(Buffer.from(await r.arrayBuffer()),b);assert.equal(h.status,200);assert.equal((await h.arrayBuffer()).byteLength,0);pairs++;}
  const missing=await fetch(origin+base+'not-a-page/');assert.equal(missing.status,404);assert.deepEqual(Buffer.from(await missing.arrayBuffer()),out.get('404.html'));modes.push({staticPreview:true,pairs,missing404:true});
 }finally{child.kill();await new Promise(r=>child.once('exit',r));}
 for(const prerender of [[],['/']]){
  const h=await serve(cfg,dir,{port:0,prerender}),origin=new URL(h.url).origin;try{
   let pairs=0;for(const [f,b]of out){if(f.startsWith('.'))continue;const u=origin+route(base,f),r=await fetch(u),head=await fetch(u,{method:'HEAD'});assert.equal(r.status,f==='404.html'?404:200);assert.deepEqual(Buffer.from(await r.arrayBuffer()),b);assert.equal(head.status,r.status);assert.equal(head.headers.get('content-length'),String(b.length));assert.equal((await head.arrayBuffer()).byteLength,0);pairs++;}
   const c=await browser.newContext({javaScriptEnabled:false}),p=await c.newPage();await c.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
   for(const f of ['index.html','_search/index.html']){await p.goto(origin+route(base,f));const can=await p.locator('head link[rel=canonical]').evaluateAll(ns=>ns.map(n=>n.getAttribute('href'))),meta=await p.locator('head meta[name=robots]').evaluateAll(ns=>ns.map(n=>n.content));assert.deepEqual(can,canonical(out.get(f).toString()));assert.deepEqual(meta,robots(out.get(f).toString())?['noindex']:[]);}
   const missing=await p.goto(origin+base+'not-a-page/');assert.equal(missing.status(),404);assert.equal(await p.locator('head link[rel=canonical]').count(),0);assert.equal(await p.locator('head meta[name=robots]').getAttribute('content'),'noindex');await c.close();modes.push({prerender,pairs,browser:3});
  }finally{await h.close();}
 }
 const prior=inventory;const invalid=run(dir,base,'https://docs.example.invalid/wrong/','build');assert.equal(invalid.status,1);assert.match(invalid.stderr,/siteUrl must be an HTTP\(S\) URL ending at base/);assert.deepEqual([...await all(path.join(dir,'dist-docs'))].map(([f,b])=>({file:f,bytes:b.length,sha:hash(b)})),prior);
 rows.push({kind,base,production:url,check,build,sourceFiles,inventory,canonicals:found,modes,invalid});
}
await browser.close();console.log(JSON.stringify({node:process.version,browser:browser.version(),rows},null,2));
