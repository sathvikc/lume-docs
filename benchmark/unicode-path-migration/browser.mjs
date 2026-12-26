// Loopback-only exact old route proof. No deployment and no request-derived file lookup.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer,request} from 'node:http';
import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {encodedPath,oldRequest,validatePairs} from './paths.mjs';
const [work,resultFile,playwright,chrome]=process.argv.slice(2).map(p=>path.resolve(p));
const {chromium}=await import(pathToFileURL(playwright).href);
const prepared=JSON.parse(await readFile(resultFile,'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const type=f=>({'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.png':'image/png','.json':'application/json','.txt':'text/plain; charset=utf-8'})[path.extname(f)]??'application/octet-stream';
const browser=await chromium.launch({executablePath:chrome,headless:true,chromiumSandbox:true});
const results=[];
try{
for(const mount of prepared.mounts){
 const {base,pages,oldRoutes,assetHashes}=mount;
 const root=path.join(work,base==='/'?'root':'sub','dist-docs');
 const files=new Map();
 for(const file of await readdir(root,{recursive:true,withFileTypes:true})){
  if(!file.isFile())continue;
  const full=path.join(file.parentPath,file.name),rel=path.relative(root,full);
  const url=base+rel;const item={body:await readFile(full),type:type(rel)};
  files.set(url,item);if(rel.endsWith('index.html'))files.set(url.slice(0,-10),item);
 }
 const routes=validatePairs(oldRoutes.map(r=>[r.old,r.to.slice(1)+'index.html']));
 const redirects=new Map(oldRoutes.map(r=>[r.old,base+r.to.slice(1)]));
 for(const [key,target] of redirects){assert.ok(routes.has(key)&&files.has(target));assert.ok(!redirects.has(target.slice(base.length)));}
 const server=createServer((req,res)=>{
  const raw=req.url.split('?')[0];
  if(files.has(raw)){const f=files.get(raw);res.writeHead(200,{'content-type':f.type});res.end(f.body);return;}
  let key;try{key=oldRequest(req.url,base);}catch{}
  if(redirects.has(key)){res.writeHead(302,{location:redirects.get(key)});res.end();return;}
  res.writeHead(404,{'content-type':'text/plain'});res.end('Not found');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const raw=pathname=>new Promise((resolve,reject)=>{const req=request(origin,{path:pathname},res=>{res.resume();res.on('end',()=>resolve({status:res.statusCode,location:res.headers.location??null}));});req.on('error',reject);req.end();});
 const negative=['%2fguide.md','%5cguide.md','%2e%2e/guide.md','%252fguide.md','%E0%A4.md','%00.md','../guide.md','/guide.md','a%5Cb.md','caf%C3%A9.md','cafe%CC%81.md',encodedPath(oldRoutes[2].old).replaceAll('%20','+'),encodedPath(oldRoutes[0].old).replace('models/','')];
 for(const suffix of negative)assert.deepEqual(await raw(base+suffix),{status:404,location:null},suffix);
 if(base!=='/')assert.equal((await raw('/'+encodedPath(oldRoutes[0].old))).status,404);
 let exactRequests=0;
 for(const r of oldRoutes){
  for(const p of [encodedPath(r.old),encodedPath(r.old).replaceAll('%2B','+'),encodedPath(r.old).replace(/%[0-9A-F]{2}/g,s=>s.toLowerCase())]){
   assert.deepEqual(await raw(base+p+'?target=https%3A%2F%2Fexample.invalid'),{status:302,location:base+r.to.slice(1)});exactRequests++;
  }
 }
 const contexts=[];
 try{
 for(const javascriptEnabled of [false,true])for(const width of [320,1280]){
  const context=await browser.newContext({javaScriptEnabled:javascriptEnabled,viewport:{width,height:800}});
  const page=await context.newPage(),outside=[],errors=[];
  await page.route('**/*',route=>{if(!route.request().url().startsWith(origin+'/')){outside.push(route.request().url());return route.abort();}return route.continue();});
  page.on('pageerror',e=>errors.push(e.message));
  const counters={pages:0,code:0,headings:0,images:0,bookmarks:0,crosslinks:0,search:0};
  for(const record of pages){
   const url=base+record.route.slice(1);assert.equal((await page.goto(origin+url)).status(),200);
   const actual=await page.locator('article pre code').evaluateAll(nodes=>nodes.map(node=>({lang:[...node.classList].find(x=>x.startsWith('language-'))?.slice(9)??'',text:node.textContent.replace(/\n$/,'')})));
   assert.deepEqual(actual.map(c=>({lang:c.lang,hash:hash(c.text)})),record.code.map(({lang,hash})=>({lang,hash})));
   counters.code+=actual.length;
   for(const heading of record.ids){const element=page.locator('article [id]').filter({hasText:heading.text});assert.ok(await element.count()>0);assert.equal(await page.locator('[id]').evaluateAll((nodes,id)=>nodes.filter(n=>n.id===id).length,heading.id),1);counters.headings++;}
   for(const img of record.images){const item=page.locator('article img[src="'+base+img.target+'"]');assert.equal(await item.count(),1);await item.scrollIntoViewIfNeeded();await item.evaluate(n=>n.decode());assert.equal(await item.getAttribute('alt'),img.alt);assert.equal(hash(await (await context.request.get(origin+base+img.target)).body()),assetHashes[img.target]);counters.images++;}
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Page overflow '+url);
   counters.pages++;
  }
  for(const r of oldRoutes){
   for(const old of [encodedPath(r.old),encodedPath(r.old).replaceAll('%2B','+')]){
    const fragment='#'+encodeURIComponent(r.fragment);const target=origin+base+r.to.slice(1)+fragment;
    await page.goto(origin+base+old+'?from=old'+fragment);
    assert.equal(page.url(),target);assert.equal(await page.locator('[id]').evaluateAll((nodes,id)=>nodes.filter(n=>n.id===id).length,r.fragment),1);
    counters.bookmarks++;
   }
  }
  for(const link of pages[0].local){
   await page.goto(origin+base);
   const target=pages.find(p=>p.to===link.target).route;
   const a=page.locator('article a[href="'+base+target.slice(1)+'"]');
   assert.equal(await a.count(),1);await a.focus();await a.press('Enter');await page.waitForURL(origin+base+target.slice(1));counters.crosslinks++;
  }
  for(const id of ['baichuan-百川智能','atom-llama2']){
   await page.goto(origin+base);const a=page.locator('article a').filter({hasText:id.startsWith('baichuan')?'Baichuan 百川智能':'Atom (llama2)'}).first();
   await a.focus();await a.press('Enter');await page.waitForURL(origin+base+'#'+encodeURIComponent(id));counters.crosslinks++;
  }
  await page.goto(origin+base+'_search/');const input=page.locator('#search-query');
  assert.equal(await input.isVisible(),javascriptEnabled);
  if(javascriptEnabled){await input.fill('环境准备');await page.waitForFunction(()=>[...document.querySelectorAll('main a')].filter(a=>a.getAttribute('href').includes('#%E7%8E%AF%E5%A2%83%E5%87%86%E5%A4%87')&&a.getClientRects().length).length===3);}
  const searchTargets=oldRoutes.filter(r=>pages.find(p=>p.route===r.to).ids.some(h=>h.id==='环境准备')).map(r=>base+r.to.slice(1)+'#'+encodeURIComponent('环境准备'));
  for(const target of searchTargets){const a=page.locator('main a[href="'+target+'"]');assert.equal(await a.isVisible(),true);counters.search++;}
  const selected=page.locator('main a[href="'+searchTargets[0]+'"]');await selected.focus();await selected.press('Enter');await page.waitForURL(origin+searchTargets[0]);
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);contexts.push({javascriptEnabled,width,...counters});await context.close();
 }
 results.push({base,rawNegative:negative.length+(base!=='/'?1:0),exactRequests,contexts});
 }finally{await new Promise(resolve=>server.close(resolve));}
}
}finally{await browser.close();}
console.log(JSON.stringify({browser:browser.version(),mounts:results},null,2));
