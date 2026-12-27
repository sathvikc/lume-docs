// Disposable wrapper over real installed Lume Docs output, not a product mode.
import assert from 'node:assert/strict';
import {mkdir,cp,writeFile,readFile,readdir,symlink} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gzipSync,brotliCompressSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {createServer} from 'node:http';
const [repo,pkg,light,dark,work,pw,chrome]=process.argv.slice(2).map(p=>path.resolve(p));
const {build,serve}=await import(pathToFileURL(path.join(pkg,'src/index.js')));
const {chromium}=await import(pathToFileURL(pw)),browser=await chromium.launch({executablePath:chrome,chromiumSandbox:true});
const sha=b=>createHash('sha256').update(b).digest('hex'),size=b=>({raw:b.length,gzip:gzipSync(b).length,brotli:brotliCompressSync(b).length}),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const files=Object.fromEntries(await Promise.all(['client.js','early.js','palette.css'].map(async f=>[f,await readFile(new URL(f,import.meta.url))])));
const lume=await readFile(path.join(pkg,'vendor/lume-js/lume.global.js')),logo={light:sha(await readFile(light)),dark:sha(await readFile(dark))};
const css=await readFile(path.join(repo,'site/theme.css'),'utf8');
const baseTokens=css.match(/:root\s*\{([^}]+)\}/)[1].split('\n').filter(s=>/^\s*--(?:bg|text|muted|line|accent|panel):/.test(s)).join('\n'),darkTokens=css.match(/@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([^}]+)\}/)[1];
files['adapted.css']=Buffer.from(':root[data-research-color="light"]{'+baseTokens+'}\n:root[data-research-color="dark"]{'+darkTokens+'}');
const roots={};
for(const base of ['/','/project/']){
 const root=path.join(work,base==='/'?'root':'sub');await mkdir(root,{recursive:true});
 for(const f of ['content','site','vendor/lume-js'])await cp(path.join(repo,f),path.join(root,f),{recursive:true});
 await cp(light,path.join(root,'light.png'));await cp(dark,path.join(root,'dark.png'));await symlink(path.dirname(pkg),path.join(root,'node_modules'));
 const config=(await readFile(path.join(repo,'lume.config.mjs'),'utf8')).replace("process.env.LUME_DOCS_BASE ?? '/'",JSON.stringify(base)).replace("process.env.LUME_DOCS_SITE_URL","undefined").replace("brand: 'Lume Docs',","brand: 'Lume Docs', logo: {light:'light.png',dark:'dark.png'},");
 await writeFile(path.join(root,'lume.config.mjs'),config);
 const cfg=(await import(pathToFileURL(path.join(root,'lume.config.mjs')))).default;
 if(base!=='/'){cfg.lang='ar';cfg.dir='rtl';} // synthetic RTL layout, not translated text
 const t=performance.now();await build(cfg,root);const buildMs=performance.now()-t;
 const native=await serve(cfg,root,{port:0,prerender:['/guide/install/']});
 const map=new Map();async function walk(dir,rel=''){for(const e of await readdir(dir,{withFileTypes:true})){const f=path.join(dir,e.name),n=rel+e.name;if(e.isDirectory())await walk(f,n+'/');else map.set(n,await readFile(f));}}await walk(path.join(root,'dist-docs'));
 roots[base]={root,base,native,map,buildMs};
}
let policy='late',delay=false,deny=false,cacheAssets=false;const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.png':'image/png','.txt':'text/plain'};
const server=createServer(async(req,res)=>{
 try{
  const route=req.url.split('?')[0],base=route.startsWith('/project/')?'/project/':'/',r=roots[base],rel=route.slice(base.length),name=rel===''||rel.endsWith('/')?rel+'index.html':rel,ext=path.extname(name);
  let b=r.map.get(name);
  if(name.startsWith('_lume/research-')){
   const f=name.slice('_lume/research-'.length);b=files[f];
   if(f==='client.js'&&delay)await sleep(900);
   if(f==='client.js'&&deny){res.writeHead(403);res.end();return;}
  }
  if(!b){res.writeHead(404);res.end();return;}
  if(ext==='.html'&&(b.includes(Buffer.from('<article'))||b.includes(Buffer.from('class="search-page"')))){
   if(base!=='/'){const u=new URL(r.native.url);u.pathname=route;const real=await fetch(u);assert.deepEqual(Buffer.from(await real.arrayBuffer()),b);}
   if(policy!=='baseline'){
    let h=b.toString();const early=policy==='early-adapted',adapt=policy!=='late';
    const select='<div data-preference-scope="'+base+'"><label class="research-preference" data-hidden="hidden" hidden>Color scheme <select data-bind="mode"><option value="system">System theme</option><option value="light">Light</option><option value="dark">Dark</option></select></label></div>';
    h=h.includes('</header>')?h.replace('</header>',select+'</header>'):h.replace('<main class="search-page">',select+'<main class="search-page">');
    h=h.replace('<source media="(prefers-color-scheme: dark)"','<source data-preference-logo media="(prefers-color-scheme: dark)"');
    // Insert early adapter immediately before first stylesheet, AFTER any
    // existing CSP meta. Do not change or weaken the original CSP policy.
    if(early)h=h.replace('<link rel="stylesheet"','<script src="'+base+'_lume/research-early.js" data-preference-scope="'+base+'"></script><link rel="stylesheet"');
    h=h.replace('</head>','<link rel="stylesheet" href="'+base+'_lume/research-palette.css">'+(adapt?'<link rel="stylesheet" href="'+base+'_lume/research-adapted.css">':'')+(!h.includes('/_lume/lume.global.js')?'<script defer src="'+base+'_lume/lume.global.js"></script>':'')+'<script defer src="'+base+'_lume/research-client.js"></script></head>');
    b=Buffer.from(h);
   }
  }
  res.writeHead(200,{'Content-Type':types[ext]??'application/octet-stream','Content-Length':b.length,'Cache-Control':cacheAssets&&ext!=='.html'?'public, max-age=60':'no-store'});res.end(req.method==='HEAD'?undefined:b);
 }catch(e){res.writeHead(500);res.end(String(e));}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const state=p=>p.evaluate(()=>({root:document.documentElement.dataset.researchColor??null,bg:getComputedStyle(document.body).backgroundColor,accent:getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),scheme:getComputedStyle(document.documentElement).colorScheme,src:document.querySelector('img.brand-logo')?.currentSrc??null,select:document.querySelector('[data-preference-scope] select')?.value??null,visible:!!document.querySelector('[data-preference-scope] label:not([hidden])'),width:document.documentElement.scrollWidth,viewport:innerWidth}));
const expected=(mode,os,adapt)=>{const chosen=mode==='system'?os:mode;return (adapt||mode==='system')?(chosen==='light'?'#14695e':'#86dfca'):(chosen==='light'?'#155e75':'#68d3eb');};
async function check(p,mode,os,adapt){const end=Date.now()+5000,chosen=mode==='system'?os:mode;let v;while(Date.now()<end){v=await state(p);if(v.root===mode&&v.visible&&v.select===mode&&(v.src===null||v.src.includes(logo[chosen]))){assert.equal(v.accent,expected(mode,os,adapt));assert.equal(v.width,v.viewport);return v;}await sleep(30);}throw Error('state timeout '+JSON.stringify(v));}
const rows=[],flash=[],safeguards=[],warm=[];
try{
 for(const base of ['/','/project/'])for(const os of ['light','dark'])for(const js of [false,true])for(const variant of ['late','adapted','early-adapted']){
  policy=variant;const adapt=variant!=='late',ctx=await browser.newContext({colorScheme:os,javaScriptEnabled:js,viewport:{width:base==='/'?320:1280,height:800}}),p=await ctx.newPage(),errors=[],external=[],blocked=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!r.url().startsWith(origin+'/'))external.push(r.url());});p.on('console',m=>{if(m.type()==='error')blocked.push(m.text());});
  const url=origin+base+'guide/install/',res=await p.goto(url);assert.equal(res.status(),200);const before=await state(p);assert.equal(await p.locator('article').count(),1);
  if(!js){assert.equal(before.visible,false);assert.equal(before.accent,expected('system',os,adapt));assert.ok(before.src.includes(logo[os]));rows.push({base,os,js,variant,before});await ctx.close();continue;}
  await check(p,'system',os,adapt);const select=p.locator('[data-preference-scope] select');await select.focus();assert.equal(await select.evaluate(e=>e===document.activeElement),true);
  // Native keyboard choice from system: choose light, then the opposite OS.
  await select.press('ArrowDown');await check(p,'light',os,adapt);const other=os==='light'?'dark':'light';await select.selectOption(other);const selected=await check(p,other,os,adapt);
  const shot=sha(await p.screenshot({path:path.join(roots[base].root,variant+'-'+os+'-selected.png')}));
  const stored=await p.evaluate(base=>localStorage.getItem('lume-docs:color:'+base),base);assert.equal(stored,other);
  await p.goto(origin+base+'guide/theme/');await check(p,other,os,adapt);await p.reload();await check(p,other,os,adapt);await p.goBack();await check(p,other,os,adapt);await p.goForward();await check(p,other,os,adapt);
  await p.goto(origin+base+'_search/');await check(p,other,os,adapt);assert.equal(await p.locator('#search-controls[hidden]').count(),0);await p.locator('#search-query').fill('theme');assert.ok((await p.locator('#search-status').textContent()).length);
  await p.goto(origin+(base==='/'?'/project/':'/')+'guide/install/');await check(p,'system',os,adapt);await p.goto(url);await check(p,other,os,adapt);
  await p.emulateMedia({colorScheme:other});await check(p,other,other,adapt);await p.emulateMedia({colorScheme:os});await select.selectOption('system');await check(p,'system',os,adapt);await p.emulateMedia({colorScheme:other});const switched=await check(p,'system',other,adapt);
  // The active OS is now 'other'. Persist the opposite explicit preference
  // immediately before the protected page, not merely a System setting.
  await select.selectOption(os);await check(p,os,other,adapt);
  const demoStored=await p.evaluate(base=>localStorage.getItem('lume-docs:color:'+base),base);assert.equal(demoStored,os);
  await p.goto(origin+base+'examples/counter/');const demo=await state(p);assert.equal(demo.visible,false);assert.equal(demo.root,null);assert.equal(demo.accent,expected('system',other,adapt));assert.ok(demo.src.includes(logo[other]));await p.frameLocator('iframe').locator('#up').press('Enter');assert.equal(await p.frameLocator('iframe').locator('#value').textContent(),'1');assert.ok(blocked.some(x=>/Content Security Policy/.test(x)));
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);rows.push({base,os,js,variant,before,selected,shot,stored,switched,demo,demoStored,demoOs:other,cspErrors:blocked.length,history:true,search:true,isolated:true,keyboard:true});await ctx.close();
 }
 for(const variant of ['baseline','late','adapted','early-adapted'])for(const base of ['/','/project/']){
  policy=variant;delay=true;const ctx=await browser.newContext({colorScheme:'light',viewport:{width:320,height:800}}),p=await ctx.newPage();
  await p.addInitScript(base=>localStorage.setItem('lume-docs:color:'+base,'dark'),base);
  const hits=[];p.on('response',r=>{if(r.url().endsWith('.png')||r.url().includes('/_lume/research-')||r.url().endsWith('lume.global.js'))hits.push(r);});
  await p.goto(origin+base+'guide/install/',{waitUntil:'commit'});await p.locator('article').waitFor({state:'visible'});await p.locator('img.brand-logo').evaluate(e=>e.decode());const first=await state(p),firstShot=sha(await p.screenshot({path:path.join(roots[base].root,'flash-'+variant+'-first.png')}));
  await p.waitForLoadState('load');const last=await state(p),lastShot=sha(await p.screenshot({path:path.join(roots[base].root,'flash-'+variant+'-last.png')}));
  const transfer=await Promise.all(hits.map(async r=>({url:new URL(r.url()).pathname,bytes:(await r.body()).length})));flash.push({variant,base,first,last,firstShot,lastShot,transfer});await ctx.close();
 }
 delay=false;policy='adapted';
 for(const problem of ['storage-denied','invalid','client-denied','early-client-denied']){
  const ctx=await browser.newContext({colorScheme:'dark',viewport:{width:320,height:800}}),p=await ctx.newPage();
  if(problem==='storage-denied')await p.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('denied','SecurityError')}}));
  if(problem==='invalid')await p.addInitScript(()=>localStorage.setItem('lume-docs:color:/','<script>bad</script>'));
  if(problem==='early-client-denied'){policy='early-adapted';await p.addInitScript(()=>localStorage.setItem('lume-docs:color:/','light'));}
  deny=problem==='client-denied'||problem==='early-client-denied';await p.goto(origin+'/guide/install/');const first=await state(p);
  if(deny){assert.equal(first.visible,false);if(problem==='early-client-denied'){assert.equal(first.root,'light');assert.ok(first.src.includes(logo.dark));}else assert.equal(first.root,null);}else{await check(p,'system','dark',true);await p.locator('[data-preference-scope] select').selectOption('light');await check(p,'light','dark',true);}
  assert.equal(await p.locator('article').count(),1);safeguards.push({problem,first,last:await state(p)});await ctx.close();
 }
 // Warm static-host cache experiment (not a production SSR/cache claim).
 cacheAssets=true;deny=false;delay=false;
 for(const variant of ['baseline','adapted','early-adapted'])for(const base of ['/','/project/']){
  policy=variant;const ctx=await browser.newContext({colorScheme:'light'}),p=await ctx.newPage();
  await p.addInitScript(base=>localStorage.setItem('lume-docs:color:'+base,'dark'),base);
  const entries=()=>p.evaluate(()=>performance.getEntriesByType('resource').map(e=>({path:new URL(e.name).pathname,transferSize:e.transferSize,encodedBodySize:e.encodedBodySize,decodedBodySize:e.decodedBodySize})));
  await p.goto(origin+base+'guide/install/');const cold=await entries();await p.goto(origin+base+'guide/theme/');const revisit=await entries();
  warm.push({base,variant,cold,revisit});await ctx.close();
 }
 console.log(JSON.stringify({version:browser.version(),rows,flash,safeguards,warm,assets:{lume:size(lume),...Object.fromEntries(Object.entries(files).map(([k,b])=>[k,size(b)]))},corpus:Object.values(roots).map(r=>({base:r.base,files:r.map.size,buildMs:r.buildMs,raw:[...r.map.values()].reduce((n,b)=>n+b.length,0)}))},null,2));
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));for(const root of Object.values(roots))await root.native.close();}
