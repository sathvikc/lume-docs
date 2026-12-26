import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {serve} from '../lume-js-dogfood/server.mjs';
const [work,playwright,chrome]=process.argv.slice(2).map(p=>path.resolve(p));
const {chromium}=await import(pathToFileURL(playwright));
const cases=JSON.parse(await readFile(path.join(work,'cases.json'),'utf8'));
const browser=await chromium.launch({executablePath:chrome,headless:true,chromiumSandbox:true});
const rows=[];
const payload=page=>page.evaluate(()=>({
 nav:performance.getEntriesByType('navigation').map(({encodedBodySize,decodedBodySize,transferSize})=>({encodedBodySize,decodedBodySize,transferSize}))[0],
 resources:performance.getEntriesByType('resource').map(({name,encodedBodySize,decodedBodySize,transferSize})=>({path:new URL(name).pathname,encodedBodySize,decodedBodySize,transferSize}))
}));
try{
 for(const c of cases)for(const encoding of ['identity','gzip','br'])for(const version of ['prior','baseline','candidate']){
  const server=await serve(path.join(work,c.dir,version,'dist-docs'),c.base,encoding);
  try{
   const context=await browser.newContext(),page=await context.newPage(),errors=[],outside=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text());});
   page.on('request',r=>{if(!r.url().startsWith(server.origin+'/'))outside.push(r.url());});
   for(const [i,entry] of c.entries.entries()){
    await page.goto(server.origin+c.base+entry.slice(1)+'_search/');
    await page.locator('#search-controls').waitFor({state:'visible'});
    rows.push({mode:c.mode,base:c.base,encoding,version,entry,warm:i>0,payload:await payload(page)});
   }
   assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);await context.close();
  }finally{await server.close();}
 }
}finally{await browser.close();}
console.log(JSON.stringify({browser:browser.version(),rows},null,2));
