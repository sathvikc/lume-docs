import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {serve} from './server.mjs';
const [work,playwright,chrome]=process.argv.slice(2).map(p=>path.resolve(p));
const {chromium}=await import(pathToFileURL(playwright).href);
const browser=await chromium.launch({executablePath:chrome,headless:true,chromiumSandbox:true});
const observations=[];
try{
 for(const version of ['baseline','candidate']){
  const host=await serve(path.join(work,'root-search',version,'dist-docs'),'/');
  const context=await browser.newContext(),page=await context.newPage(),messages=[],errors=[];
  page.on('console',m=>{if(['warning','error'].includes(m.type()))messages.push({type:m.type(),text:m.text()});});page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto(host.origin+'/docs/_search/');await page.locator('#search-controls').waitFor({state:'visible'});
   const initial=messages.length;
   await page.locator('#search-query').fill('repeat()');
   await page.waitForFunction(()=>document.getElementById('search-status').textContent==='13 entries');
   await page.waitForTimeout(100);
   const typed=messages.length;
   await page.locator('#search-clear').click();
   await page.waitForFunction(()=>document.getElementById('search-status').textContent==='356 entries');
   await page.waitForTimeout(100);
   observations.push({version,initial,typed,cleared:messages.length,messages,errors});
   assert.deepEqual(errors,[]);
  }finally{await context.close();await host.close();}
 }
}finally{await browser.close();}
console.log(JSON.stringify({browser:browser.version(),observations},null,2));
