import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {serve} from './server.mjs';
const [work,playwright,chrome]=process.argv.slice(2).map(p=>path.resolve(p));
const {chromium}=await import(pathToFileURL(playwright).href);
const cases=JSON.parse(await readFile(path.join(work,'cases.json'),'utf8'));
const browser=await chromium.launch({executablePath:chrome,headless:true,chromiumSandbox:true});
const results=[];
try{
for(const c of cases.filter(x=>['clipboard','own'].includes(x.mode))){
 for(const version of ['baseline','candidate']){
  const server=await serve(path.join(work,c.dir,version,'dist-docs'),c.base);
  const url=server.origin+c.base+(c.mode==='own'?'examples/counter/':'');
  try{
   const checks=[];
   for(const width of [320,1280]){
    const context=await browser.newContext({viewport:{width,height:800}});
    const errors=[],outside=[],consoleErrors=[];
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(server.origin+'/'))outside.push(r.url());});page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
    if(c.mode==='clipboard'){
     await context.grantPermissions(['clipboard-read','clipboard-write'],{origin:server.origin});
     await page.goto(url);
     const buttons=page.locator('article .lume-copy-controls button');
     assert.equal(await buttons.count(),3);
     assert.equal(await buttons.nth(0).textContent(),'نسخ');assert.equal(await buttons.nth(0).getAttribute('lang'),'ar');assert.equal(await buttons.nth(0).getAttribute('dir'),'rtl');
     assert.equal(await buttons.nth(2).isVisible(),false);
     const expected=await page.locator('article pre code').first().textContent();
     await buttons.nth(0).focus();await buttons.nth(0).press('Enter');
     await page.waitForFunction(()=>document.querySelector('article .lume-copy-controls [role="status"]').textContent==='تم النسخ');
     assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),expected);
     await page.locator('article details summary').click();assert.equal(await buttons.nth(2).isVisible(),true);
     await buttons.nth(2).click();await page.waitForFunction(()=>[...document.querySelectorAll('article .lume-copy-controls [role="status"]')][2].textContent==='تم النسخ');
     assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),await page.locator('article pre code').nth(2).textContent());
     checks.push({width,nativeClipboard:true,hiddenDisclosure:true,keyboard:true});
    }else{
     await page.goto(url);
     const iframe=page.locator('iframe');assert.equal(await iframe.getAttribute('sandbox'),'allow-scripts');assert.equal(await iframe.getAttribute('referrerpolicy'),'no-referrer');
     const frame=page.frameLocator('iframe');
     await frame.locator('#up').focus();await frame.locator('#up').press('Enter');await frame.locator('#up').click();
     assert.equal(await frame.locator('#value').textContent(),'2');
     await frame.locator('#reset').click();assert.equal(await frame.locator('#value').textContent(),'0');
     const child=page.frames().find(f=>f!==page.mainFrame());assert.ok(child);
     const denied=await child.evaluate(async url=>{try{await fetch(url);return false;}catch{return true;}},server.origin+c.base+'csp-probe');
     assert.equal(denied,true);assert.ok(!server.requests.some(r=>r.pathname.endsWith('csp-probe')));
     assert.ok(consoleErrors.every(m=>/Content Security Policy|Refused to connect/i.test(m)),JSON.stringify(consoleErrors));
     checks.push({width,counter:true,keyboard:true,cspFetchDenied:true});
    }
    assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);if(c.mode==='clipboard')assert.deepEqual(consoleErrors,[]);
    await context.close();
   }
   const nojs=await browser.newContext({javaScriptEnabled:false}),p=await nojs.newPage();await p.goto(url);
   if(c.mode==='clipboard'){assert.equal(await p.locator('article pre code').count(),3);assert.equal(await p.locator('article .lume-copy-controls button').count(),0);}
   else assert.equal(await p.frameLocator('iframe').locator('#value').textContent(),'0');
   await nojs.close();
   if(c.mode==='clipboard'){
    const ctx=await browser.newContext();
    await ctx.addInitScript(()=>{window.__copy=[];Object.defineProperty(navigator.clipboard,'writeText',{value:text=>new Promise((resolve,reject)=>window.__copy.push({text,resolve,reject}))});});
    const p=await ctx.newPage();await p.goto(url);
    const buttons=p.locator('article .lume-copy-controls button'),status=p.locator('article .lume-copy-controls [role="status"]').first();
    await buttons.first().dispatchEvent('click');assert.equal(await p.evaluate(()=>window.__copy.length),0);
    await buttons.first().click();await buttons.first().click();
    await p.evaluate(()=>window.__copy[1].reject(Error('controlled rejection')));
    await p.waitForFunction(()=>document.querySelector('article .lume-copy-controls [role="status"]').textContent==='فشل النسخ');
    await p.evaluate(()=>window.__copy[0].resolve());await p.waitForTimeout(50);assert.equal(await status.textContent(),'فشل النسخ');
    await buttons.first().click();await p.locator('article pre').first().evaluate(n=>{n.hidden=true;});
    await p.evaluate(()=>window.__copy[2].resolve());await p.waitForTimeout(50);assert.equal(await status.textContent(),'');await ctx.close();
    const fallback=await browser.newContext();await fallback.addInitScript(()=>{Object.defineProperty(Element.prototype,'checkVisibility',{value:undefined});});
    const fp=await fallback.newPage();await fp.goto(url);assert.equal(await fp.locator('article .lume-copy-controls button').count(),0);await fallback.close();
    if(version==='candidate'){
     const failed=await browser.newContext();await failed.route('**/lume.global.js',r=>r.abort());
     const p=await failed.newPage();await p.goto(url);assert.equal(await p.locator('article .lume-copy-controls button').count(),0);assert.equal(await p.locator('article pre code').count(),3);await failed.close();
    }
    checks.push({race:true,untrustedRefused:true,hiddenResultSuppressed:true,missingVisibilityFallback:true,runtimeFailureFallback:version==='candidate'});
   }
   results.push({base:c.base,mode:c.mode,version,checks,noJS:true});
  }finally{await server.close();}
 }
}
}finally{await browser.close();}
console.log(JSON.stringify({browser:browser.version(),results},null,2));
