// Focused actual browser controls, not a conformance or production audit.
import assert from 'node:assert/strict';
import {fork} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
const [work,packageDir,playwright,chrome,axe]=process.argv.slice(2).map(p=>path.resolve(p));
const cases=JSON.parse(await readFile(path.join(work,'cases.json'),'utf8'));
const {chromium}=await import(pathToFileURL(playwright));
const browser=await chromium.launch({executablePath:chrome,headless:true,chromiumSandbox:true});
const hybrid=process.env.LUME_DOCS_BENCH_PRERENDER==='1';
const production=hybrid||process.env.LUME_DOCS_BENCH_PRODUCTION==='1';
const serverFile=fileURLToPath(new URL(hybrid?'../prerender/server.mjs':production?'../node-serve/server.mjs':'./server.mjs',import.meta.url)),children=new Set(),results=[];
async function start(c,kind){
 const child=fork(serverFile,[hybrid&&kind==='ssr'?'hybrid':kind,path.join(work,c.name,kind),packageDir,c.base],{stdio:['ignore','ignore','pipe','ipc']});children.add(child);
 let error='';child.stderr.on('data',b=>error+=b);
 const ready=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error(error||'startup timeout')),120000);child.once('message',r=>{clearTimeout(timer);resolve(r);});child.once('exit',code=>{clearTimeout(timer);reject(Error(code+' '+error));});});
 return {child,origin:'http://127.0.0.1:'+ready.port};
}
const stop=s=>new Promise(resolve=>{s.child.once('exit',()=>{children.delete(s.child);resolve();});s.child.send('stop');});
const open=async(ctx,s)=>{const page=await ctx.newPage(),errors=[],outside=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(s.origin+'/')&&!r.url().startsWith('about:'))outside.push(r.url());});return {page,errors,outside};};
// A URL can be committed before its new reading DOM is ready. Wait for the
// exact target and visible article rather than assert an instantaneous count.
// A direct 200 visit independently verifies that the reached article is the
// intended content: a wrong redirect, missing page or wrong article still fails.
async function articleAt(page,url){
 await page.waitForURL(url,{waitUntil:'domcontentloaded'});
 const article=page.locator('main article');
 await article.waitFor({state:'visible'});
 assert.equal(page.url(),url);assert.equal(await article.count(),1);
 return {sha:createHash('sha256').update(await article.innerHTML()).digest('hex'),
  title:await page.title(),canonical:await page.locator('link[rel=canonical]').getAttribute('href')};
}
async function confirmArticle(page,url){
 const reached=await articleAt(page,url);
 const direct=await page.goto(url,{waitUntil:'domcontentloaded'});assert.equal(direct.status(),200);
 assert.deepEqual(reached,await articleAt(page,url));
 return reached;
}
try{
 for(const c of cases)for(const kind of ['ssg','ssr']){
  const s=await start(c,kind),base=s.origin+c.base,checks=[],scans=[];
  try{
   const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:800}}),{page,errors,outside}=await open(ctx,s);
   const url=c.mode==='historical'?'docs/api/core/state/':c.mode==='locales'?'ja/':'guide/install/';
   const r=await page.goto(base+url);assert.equal(r.status(),200);
   // Native heading bookmark, including an actual no-JS activation.
   const toc=page.locator('aside a[href^="#"]').first();
   if(await toc.count()){
    const fragment=await toc.getAttribute('href');await toc.focus();await toc.press('Enter');
    await page.waitForURL(u=>u.hash===fragment);
    assert.equal(await page.evaluate(f=>Boolean(document.getElementById(decodeURIComponent(f.slice(1)))),fragment),true);
    checks.push({bookmark:fragment});
   }
   if(c.mode==='historical'){
    const menu=page.locator('nav.versions details summary');await menu.focus();await menu.press('Enter');
    const target=page.locator('nav.versions a:not([aria-current])').first(),href=await target.getAttribute('href');await target.focus();await target.press('Enter');
    checks.push({versionTarget:href,article:await confirmArticle(page,s.origin+href)});
    const aliases=JSON.parse(await readFile(path.join(work,c.name,'ssg/dist-docs/redirects.json'),'utf8'));
    const [from,to]=Object.entries(aliases).find(([a,b])=>!b.includes('#'));
    // The generated static HTML fallback works in both modes. No claim it
    // preserves an incoming fragment; true HTTP redirects are prior research.
    await page.goto(base+from.slice(1));
    checks.push({alias:{from,to,article:await confirmArticle(page,s.origin+to)}});
   }else if(c.mode==='locales'){
    const target=page.locator('nav.languages a[hreflang="ar"]');const href=await target.getAttribute('href');await target.focus();await target.press('Enter');const article=await confirmArticle(page,s.origin+href);
    assert.equal(await page.locator('html').getAttribute('dir'),'rtl');assert.equal(await page.locator('link[rel=alternate][hreflang="ja"]').count(),1);checks.push({translation:href,article});
   }
   const missing=await page.goto(base+'missing-proof-route/');assert.equal(missing.status(),404);assert.ok(!await page.locator('body').innerText().then(v=>v.includes('missing-proof-route')));
   checks.push({missing:404});assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);await ctx.close();
   // Native Clipboard actual permission (not mocked), with a real code page.
   if(c.mode==='historical'||c.mode==='locales'){
    const copyContext=await browser.newContext({viewport:{width:320,height:800}});await copyContext.grantPermissions(['clipboard-read','clipboard-write'],{origin:s.origin});
    const {page:p,errors:copyErrors,outside:copyOutside}=await open(copyContext,s);
    await p.goto(base+(c.mode==='historical'?'docs/2.6/api/core/state/':'ar/'));
    const first=p.locator('article .lume-copy-controls button').first(),code=await p.locator('article pre code').first().textContent();await first.focus();await first.press('Enter');
    await p.waitForFunction(()=>document.querySelector('article .lume-copy-controls [role="status"]').textContent.length>0);
    assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),code);checks.push({clipboard:true});
    assert.deepEqual(copyErrors,[]);assert.deepEqual(copyOutside,[]);await copyContext.close();
   }
   for(const width of [320,1280]){
    // Only scan-time CSP bypass, never used for native behavioral tests.
    const scanContext=await browser.newContext({viewport:{width,height:800},bypassCSP:true}),{page:p}=await open(scanContext,s);
    const reading=c.mode==='historical'?'docs/api/core/state/':c.mode==='locales'?'ar/':'examples/counter/';
    const response=await p.goto(base+reading);assert.equal(response.status(),200);
    const nav=await p.evaluate(()=>{const x=performance.getEntriesByType('navigation')[0];return {responseStart:x.responseStart,domContentLoaded:x.domContentLoadedEventEnd,bytes:x.encodedBodySize};});
    await p.addScriptTag({path:axe});
    const scan=await p.evaluate(async()=>{const {violations,incomplete,passes}=await window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});return {violations:violations.map(x=>({id:x.id,nodes:x.nodes.map(n=>n.target)})),incomplete:incomplete.map(x=>x.id),passes:passes.length};});
    scans.push({width,nav,...scan});await scanContext.close();
   }
   results.push({case:c.name,kind,checks,scans});console.error(c.name,kind,'extra browser pass');
  }finally{await stop(s);}
 }
 for(const c of cases){const [a,b]=results.filter(r=>r.case===c.name);assert.deepEqual(a.checks,b.checks);assert.deepEqual(a.scans.map(({nav,...x})=>x),b.scans.map(({nav,...x})=>x));}
}finally{await browser.close();for(const child of children)child.kill();}
console.log(JSON.stringify({browser:browser.version(),...(production?{mode:'installed serve'}:{}),results},null,2));
