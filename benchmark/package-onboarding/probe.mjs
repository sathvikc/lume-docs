// Local documentation adoption/delivery proof. Source checkout is read-only;
// all generated HTML and large source media stay in disposable work folders.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile,readdir,cp} from 'node:fs/promises';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {pathToFileURL,fileURLToPath} from 'node:url';
import path from 'node:path';
const [source,work,oldPkg,newPkg,pw,chrome]=process.argv.slice(2).map(p=>path.resolve(p));
const {chromium}=await import(pathToFileURL(pw)),browser=await chromium.launch({executablePath:chrome,chromiumSandbox:true});
const prepare=fileURLToPath(new URL('prepare.mjs',import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
const run=(pkg,cwd,...args)=>{const start=performance.now(),r=spawnSync(process.execPath,[path.join(pkg,'src/cli.js'),...args],{cwd,encoding:'utf8',timeout:90000});return{status:r.status,stdout:r.stdout.trim(),stderr:r.stderr.trim(),ms:performance.now()-start};};
async function files(root,rel=''){const map=new Map();async function walk(d,p){for(const e of(await readdir(d,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const f=path.join(d,e.name),n=p+e.name;if(e.isDirectory())await walk(f,n+'/');else map.set(n,await readFile(f));}}await walk(root,rel);return map;}
const route=(base,name)=>base+(name.endsWith('index.html')?name.slice(0,-10):name);
const mime={'.html':'text/html; charset=utf-8','.png':'image/png','.gif':'image/gif','.css':'text/css','.js':'text/javascript','.xml':'application/xml','.json':'application/json','.txt':'text/plain'};
async function staticHost(base,map){
 const srv=createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(!['GET','HEAD'].includes(req.method)||!u.pathname.startsWith(base)){res.writeHead(404);res.end();return;}const rel=u.pathname.slice(base.length),f=rel===''||rel.endsWith('/')?rel+'index.html':rel,b=map.get(f);if(!b){const err=map.get('404.html');res.writeHead(404,{'Content-Type':mime['.html'],'Content-Length':err.length});res.end(req.method==='HEAD'?undefined:err);return;}res.writeHead(f==='404.html'?404:200,{'Content-Type':mime[path.extname(f)]??'application/octet-stream','Content-Length':b.length,'Cache-Control':'no-store'});res.end(req.method==='HEAD'?undefined:b);});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));return{url:'http://127.0.0.1:'+srv.address().port+base,close:()=>new Promise(r=>{srv.closeAllConnections();srv.close(r);})};
}
const results=[],snapshots=new Map(),screens=[];
try{
 for(const base of ['/','/copilot-cost-analyzer/'])for(const variant of ['unadapted','inline','linked']){
  const mount=base==='/'?'root':'sub';
  // The old unadapted fixture establishes the actual raw logo loss.
  for(const [label,pkg] of variant==='unadapted'?[['old',oldPkg]]:[['old',oldPkg],['new',newPkg]]){
   const root=path.join(work,mount,variant,label);await mkdir(root,{recursive:true});const init=run(pkg,root,'init');assert.equal(init.status,0,init.stderr);
   const second=run(pkg,root,'init');assert.equal(second.status,1);assert.match(second.stderr,/Already exists/);
   const prep=JSON.parse(execFileSync(process.execPath,[prepare,source,root,base,variant],{encoding:'utf8'}));
   const inspect=run(pkg,root,'inspect','docs','--json');assert.equal(inspect.status,0,inspect.stderr);
   const report=JSON.parse(inspect.stdout),findings=report.files.find(f=>f.path==='README.md').findings;
   assert.equal(findings.some(f=>f.code==='raw-html'),variant==='unadapted');
   assert.equal(findings.some(f=>f.code==='missing-source-reference'&&f.message.includes('LICENSE')),label==='new');
   const check=run(pkg,root,'check'),build=run(pkg,root,'build');assert.equal(check.status,0,check.stderr);assert.equal(build.status,0,build.stderr);
   const map=await files(path.join(root,'dist-docs')),key=mount+'|'+variant;
   if(label==='old')snapshots.set(key,map);else{assert.deepEqual([...map.keys()],[...snapshots.get(key).keys()]);for(const [f,b] of map)assert.deepEqual(b,snapshots.get(key).get(f),f);}
   const inventory=[...map].map(([f,b])=>({file:f,bytes:b.length,sha:sha(b)}));
   results.push({base,variant,label,init,second,prep,inspect:report,check,build,inventory});
   if(label!=='new'&&variant!=='unadapted')continue;
   // Deployment dry-run: copy only public artifacts into an independent
   // static-host snapshot; do not configure, upload to or contact a provider.
   const artifact=path.join(root,'artifact');await mkdir(artifact);
   for(const [f,b] of map){if(f==='.lume-docs-output')continue;const dst=path.join(artifact,f);await mkdir(path.dirname(dst),{recursive:true});await writeFile(dst,b);}
   const hosted=await staticHost(base,await files(artifact));
   const {serve}=await import(pathToFileURL(path.join(pkg,'src/index.js'))),cfg=(await import(pathToFileURL(path.join(root,'lume.config.mjs')))).default,ssr=await serve(cfg,root,{port:0,prerender:['/']});
   try{
    let publicFiles=0;
    for(const [f,b] of map){if(f.startsWith('.'))continue;for(const h of [hosted,ssr]){const url=new URL(h.url);url.pathname=route(base,f);const r=await fetch(url);assert.equal(r.status,f==='404.html'?404:200,f);assert.deepEqual(Buffer.from(await r.arrayBuffer()),b,f);const head=await fetch(url,{method:'HEAD'});assert.equal(head.status,r.status);assert.equal(head.headers.get('content-length'),String(b.length));assert.equal((await head.arrayBuffer()).byteLength,0);}publicFiles++;}
    for(const h of [hosted,ssr]){assert.equal((await fetch(h.url+'not-a-page/')).status,404);if(base!=='/')assert.equal((await fetch(new URL('/',h.url))).status,404);}
    const browserRows=[];
    for(const width of [320,1280])for(const js of [false,true]){
     const ctx=await browser.newContext({viewport:{width,height:800},javaScriptEnabled:js}),p=await ctx.newPage(),outside=[],errors=[],images=[];
     p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!r.url().startsWith(new URL(hosted.url).origin+'/'))outside.push(r.url());});p.on('response',r=>{if(/\.(?:png|gif)$/.test(r.url()))images.push(r);});
     await p.goto(hosted.url);assert.equal(await p.locator('article').count(),1);assert.equal(await p.locator('script').count(),0);
     const logo=await p.getByAltText('Copilot Cost Analyzer Logo').count();assert.equal(logo,variant==='unadapted'?0:1);
     const imgs=await p.locator('article img').evaluateAll(ns=>ns.map(n=>({path:new URL(n.src).pathname,alt:n.alt,w:n.naturalWidth,h:n.naturalHeight})));assert.ok(imgs.every(n=>n.alt&&n.w>0&&n.h>0));assert.equal(imgs.length,variant==='inline'?7:6);
     const gif=images.filter(r=>r.url().endsWith('/demo.gif'));assert.equal(gif.length,variant==='linked'?0:1);
     const imageBytes=(await Promise.all(images.map(async r=>({path:new URL(r.url()).pathname,bytes:(await r.body()).length}))));const total=imageBytes.reduce((n,r)=>n+r.bytes,0);
     const widthInfo=await p.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth}));assert.equal(widthInfo.viewport,widthInfo.document);
     const sourceLinks=await p.locator('article a').evaluateAll(ns=>ns.map(n=>n.getAttribute('href')));assert.ok(sourceLinks.includes('https://github.com/sathvikc/copilot-cost-analyzer/blob/1a5ca8d024fe32b2098083c2f29260f34a2a287f/LICENSE'));
     const canonical=await p.locator('link[rel=canonical]').getAttribute('href');assert.equal(canonical,'https://docs.example.invalid'+base);
     const headings=await p.locator('article h2,article h3').evaluateAll(ns=>ns.map(n=>[n.id,n.textContent])),code=await p.locator('article pre code').allTextContents();
     const checksum=sha(JSON.stringify({headings,code}));screens.push({base,variant,width,js,checksum});
     await p.keyboard.press('Tab');assert.equal(await p.locator(':focus').getAttribute('class'),'skip');await p.keyboard.press('Enter');await p.waitForURL('**#content');assert.equal(new URL(p.url()).hash,'#content');const skipFocus=await p.evaluate(()=>document.activeElement?.id||document.activeElement?.tagName);await p.keyboard.press('Tab');const nextFocus=await p.evaluate(()=>({inside:!!document.activeElement?.closest('main'),tag:document.activeElement?.tagName}));assert.ok(nextFocus.inside);
     if(variant==='linked'){const href=await p.getByRole('link',{name:'Watch the demo (GIF)'}).getAttribute('href');assert.equal(href,base+'assets/screenshots/demo.gif');const res=await p.goto(new URL(href,hosted.url).href);assert.equal(res.headers()['content-type'],'image/gif');assert.equal((await res.body()).length,map.get('assets/screenshots/demo.gif').length);await p.goto(hosted.url);}
     await p.goto(hosted.url+'changelog/');assert.match(await p.locator('article').textContent(),/0\.9\.0/);
     await p.goto(hosted.url+'_search/');let search;
     if(js){const input=p.locator('#search-query');await input.fill('cache break classification');await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const link=p.locator('#search-results>li:not([hidden]) a').first();assert.match(await link.textContent(),/Cache Break Classification/);const href=await link.getAttribute('href');assert.ok(href.startsWith(base+'#'));await link.focus();await link.press('Enter');await p.locator('article').waitFor();await p.goBack();await input.waitFor();assert.equal(await input.inputValue(),'cache break classification');search='keyboard result and Back';}
     else{assert.equal(await p.locator('#search-controls').isVisible(),false);assert.ok(await p.locator('#search-results>li').count()>10);search='native full list';}
     assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);browserRows.push({width,js,logo,images:imgs,imageBytes,total,headingsCodeSha:checksum,skipFocus,nextFocus,search});
     await ctx.close();
    }
    results.at(-1).delivery={publicFiles,browserRows,artifactFiles:(await files(artifact)).size};
   }finally{await hosted.close();await ssr.close();}
  }
 }
 // Compare actual emitted headings/code sequences: exact known source
 // adaptation changes only the reviewed image and optional demo presentation.
 for(const width of [320,1280])for(const js of [false,true])assert.equal(new Set(screens.filter(r=>r.width===width&&r.js===js).map(r=>r.checksum)).size,1);
}finally{await browser.close();}
console.log(JSON.stringify({browser:browser.version(),results},null,2));
