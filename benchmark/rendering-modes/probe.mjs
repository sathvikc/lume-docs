import assert from 'node:assert/strict';
import {fork} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,readdir,stat} from 'node:fs/promises';
import {request,Agent} from 'node:http';
import {gunzipSync} from 'node:zlib';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const [work,packageDir,playwright,chrome,axe]=process.argv.slice(2).map(p=>path.resolve(p));
const cases=JSON.parse(await readFile(path.join(work,'cases.json'),'utf8'));
const {chromium}=await import(pathToFileURL(playwright));
const browser=await chromium.launch({executablePath:chrome,headless:true,chromiumSandbox:true});
const hybrid=process.env.LUME_DOCS_BENCH_PRERENDER==='1';
const production=hybrid||process.env.LUME_DOCS_BENCH_PRODUCTION==='1';
const serverFile=fileURLToPath(new URL(hybrid?'../prerender/server.mjs':production?'../node-serve/server.mjs':'./server.mjs',import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
const empty=Buffer.alloc(0);
const children=new Set();
const open=async(c,kind)=>{
 const project=path.join(work,c.name,kind),started=performance.now(),child=fork(serverFile,[hybrid&&kind==='ssr'?'hybrid':kind,project,packageDir,c.base],{stdio:['ignore','ignore','pipe','ipc']});
 children.add(child);let err='';child.stderr.on('data',b=>err+=b);
 const ready=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Server startup timeout '+err)),120000);child.once('message',m=>{clearTimeout(timer);resolve(m);});child.once('exit',code=>{clearTimeout(timer);reject(Error('Server exited '+code+' '+err));});});
 assert.equal(ready.type,'ready');
 return {child,ready:{...ready,parentWallMs:performance.now()-started},origin:'http://127.0.0.1:'+ready.port,agent:new Agent({keepAlive:true,maxSockets:8})};
};
const stop=server=>new Promise(resolve=>{server.agent.destroy();server.child.once('exit',()=>{children.delete(server.child);resolve();});server.child.send('stop');});
const metrics=server=>new Promise(resolve=>{server.child.once('message',resolve);server.child.send('metrics');});
const get=(server,url,{method='GET',encoding='identity',headers={}}={})=>new Promise((resolve,reject)=>{
 const start=performance.now(),req=request({host:'127.0.0.1',port:server.ready.port,path:url,method,agent:server.agent,headers:{'Accept-Encoding':encoding,...headers}},res=>{
    let first=performance.now(),chunks=[];res.on('data',b=>chunks.push(b));res.on('end',()=>{
        const wire=Buffer.concat(chunks),body=res.headers['content-encoding']==='gzip'&&method!=='HEAD'?gunzipSync(wire):wire;
        resolve({status:res.statusCode,headers:res.headers,body,wire:wire.length,ttfbMs:first-start,totalMs:performance.now()-start});
    });res.on('error',reject);
 });req.on('error',reject);req.end();
});
const inventory=async(root,rel='')=>{
 const all=[];for(const ent of (await readdir(path.join(root,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
    const name=rel+ent.name;if(name==='node_modules'&&ent.isSymbolicLink())continue;if(ent.isDirectory())all.push(...await inventory(root,name+'/'));else if(ent.isFile()){const b=await readFile(path.join(root,name));all.push({name,bytes:b.length,sha:sha(b)});}else assert.fail('nonfile');
 }return all;
};
const route=(base,name)=>base+(name==='index.html'?'':name.endsWith('/index.html')?name.slice(0,-10):name);
const compareBody=(a,b,expected)=>{
 assert.equal(a.status,b.status);
 // Production follows the existing preview MIME mapping for plain text
 // downloads. The older research static server added an explicit charset.
 const plainText=production&&a.headers['content-type']==='text/plain; charset=utf-8'&&b.headers['content-type']==='text/plain';
 if(!plainText)assert.equal(a.headers['content-type'],b.headers['content-type']);
 assert.equal(a.headers['content-length'],b.headers['content-length']);assert.equal(a.headers['content-encoding'],b.headers['content-encoding']);
 assert.equal(a.headers['cache-control'],'no-store');assert.equal(b.headers['cache-control'],'private, no-store');
 assert.equal(a.headers['x-content-type-options'],'nosniff');assert.equal(b.headers['x-content-type-options'],'nosniff');
 assert.equal(a.wire,b.wire);assert.deepEqual(a.body,b.body);
 if(expected)assert.equal(sha(a.body),expected);
};
async function parity(c,a,b,rows){
 const results=[];
 for(const file of rows.filter(f=>!f.name.split('/').some(s=>s.startsWith('.')))){
  const url=route(c.base,file.name),x=await get(a,url),y=await get(b,url);
  compareBody(x,y,file.sha);assert.equal(x.status,file.name==='404.html'?404:200);
  results.push({file:file.name,bytes:x.body.length,sha:file.sha,status:x.status,...(production&&x.headers['content-type']!==y.headers['content-type']?{staticType:x.headers['content-type'],serveType:y.headers['content-type']}: {})});
 }
 const reading=JSON.parse(await readFile(path.join(work,c.name,'ssg/dist-docs/manifest.json'),'utf8'));
 const selected=reading.slice(0,3).map(r=>c.base+r.route.slice(1)),bad=[];
 for(const url of [...selected,c.base+'definitely-missing/']){
  const encoding=production?'identity':'gzip';
  const g=await get(a,url,{encoding}),h=await get(b,url,{encoding});compareBody(g,h);
  if(production){const accepted=await get(b,url,{encoding:'gzip'});assert.equal(accepted.headers['content-encoding'],undefined);assert.deepEqual(h.body,accepted.body);}
  const x=await get(a,url,{method:'HEAD',encoding}),y=await get(b,url,{method:'HEAD',encoding});compareBody(x,y);assert.deepEqual(x.body,empty);assert.equal(x.headers['content-length'],g.headers['content-length']);
 }
 for(const item of [
    {path:c.base+'../lume.config.mjs'},{path:c.base+'%2e%2e/lume.config.mjs'},
    {path:c.base+'%2fetc/passwd'},{path:c.base+'%5Csecret'},{path:c.base+'.lume-docs-output'},
    {path:c.base+'%ZZ'},{path:c.base+'//docs/'},{path:c.base+'%00'},
    {path:c.base,method:'POST'},{path:c.base,headers:{Host:'untrusted.invalid'}},
    {path:'/outside-base-invalid-path/'}
 ]){
   const x=await get(a,item.path,item),y=await get(b,item.path,item);
   if(!production)compareBody(x,y);
   if(production&&item.method==='POST'){assert.equal(y.status,405);assert.equal(y.headers.allow,'GET, HEAD');}else assert.equal(y.status,404);assert.ok(!y.body.toString().includes('lume.config.mjs')&&!y.body.toString().includes('untrusted.invalid'));
   bad.push({path:item.path,status:y.status,sha:sha(y.body)});
 }
 const q=selected[0]+'?q=%3Cscript%3Esecret%3C%2Fscript%3E';
 const x=await get(a,selected[0]),y=await get(b,q,{headers:{Cookie:'session=private-marker',Authorization:'Bearer private-marker','X-Forwarded-Host':'untrusted.invalid'}});
 compareBody(x,y);assert.ok(!y.body.toString().includes('private-marker')&&!y.body.toString().includes('untrusted.invalid'));
 return {files:results,reading:reading.length,bad,...(production?{headIdentityCases:selected.length+1,gzipIdentityFallback:selected.length+1}:{headGzipCases:selected.length+1}),queryCookieHostIndependent:true};
}
async function browserProbe(c,a,b,rows){
 const paths=c.mode==='historical'?['docs/','docs/api/core/state/','docs/2.6/api/core/state/','docs/next/']:c.mode==='locales'?['ja/','ar/']:['','examples/counter/'];
 const results=[];
 for(const js of [false,true])for(const suffix of paths){
  const samples=[];
  for(const s of [a,b]){
   const context=await browser.newContext({javaScriptEnabled:js,viewport:{width:320,height:800}}),page=await context.newPage(),errors=[],outside=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text());});page.on('request',r=>{if(!r.url().startsWith(s.origin+'/')&&!r.url().startsWith('about:'))outside.push(r.url());});
   const response=await page.goto(s.origin+c.base+suffix);assert.equal(response.status(),200);
   assert.equal(await page.locator('main article').count(),1);
   const canon=await page.locator('link[rel=canonical]').getAttribute('href');assert.equal(canon,'https://docs.example.invalid'+c.base+suffix);
   const article=await page.locator('article').innerText();
   if(c.mode==='locales'&&suffix==='ar/')assert.equal(await page.locator('html').getAttribute('dir'),'rtl');
   if(c.mode==='own'&&suffix==='examples/counter/'){
     const f=page.frameLocator('iframe');
     assert.equal(await f.locator('#value').textContent(),'0');
     if(js){await f.locator('#up').press('Enter');assert.equal(await f.locator('#value').textContent(),'1');await f.locator('#reset').click();assert.equal(await f.locator('#value').textContent(),'0');const child=page.frames().find(x=>x!==page.mainFrame()),requests=[];page.on('request',r=>requests.push(r.url()));const denied=await child.evaluate(async url=>{try{await fetch(url);return false;}catch{return true;}},s.origin+c.base+'csp-probe');assert.equal(denied,true);assert.ok(!requests.some(x=>x.endsWith('csp-probe')));for(let i=errors.length-1;i>=0;i--)if(/Content Security Policy|Refused to connect/i.test(errors[i]))errors.splice(i,1);}
   }
   // Existing optional copy controls are not shown when JavaScript is off.
   if(!js)assert.equal(await page.locator('.lume-copy-controls button').count(),0);
   assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
   samples.push({article:sha(article),canon,lang:await page.locator('html').getAttribute('lang'),dir:await page.locator('html').getAttribute('dir'),scripts:await page.locator('script').count(),title:await page.title()});
   await context.close();
  }
  assert.deepEqual(samples[0],samples[1]);results.push({suffix,js,...samples[0]});
 }
 const queryRoute=c.mode==='historical'?'docs/_search/':c.mode==='locales'?'ar/_search/':'_search/',q=c.mode==='historical'?'repeat()':c.mode==='locales'?'إنشاء مشروع':'search';
 const search=[];
 for(const s of [a,b]){
  const ctx=await browser.newContext({viewport:{width:320,height:800}}),page=await ctx.newPage(),errors=[],outside=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text());});page.on('request',r=>{if(!r.url().startsWith(s.origin+'/'))outside.push(r.url());});
  await page.goto(s.origin+c.base+queryRoute);
  await page.locator('#search-query').fill(q);
  const snapshot=async()=>page.evaluate(()=>({query:document.querySelector('#search-query').value,status:document.querySelector('#search-status').textContent,rows:[...document.querySelectorAll('#search-results li')].map(x=>[x.querySelector('a').getAttribute('href'),x.hidden])}));
  const before=await snapshot();assert.ok(before.rows.some(x=>!x[1]));
  const result=page.locator('#search-results li:not([hidden]) a').first();const target=new URL(await result.getAttribute('href'),page.url()).href;await result.focus();await page.keyboard.press('Enter');await page.waitForURL(target);await page.goBack();await page.locator('#search-controls').waitFor({state:'visible'});
  const after=await snapshot();assert.deepEqual(before,after);
  search.push({count:before.rows.filter(x=>!x[1]).length,status:before.status,hash:sha(JSON.stringify(before)),restored:true});
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);await ctx.close();
  const nojs=await browser.newContext({javaScriptEnabled:false}),p=await nojs.newPage();await p.goto(s.origin+c.base+queryRoute);assert.equal(await p.locator('#search-results li:visible').count(),before.rows.length);assert.ok(!await p.locator('#search-controls').isVisible());await nojs.close();
 }
 assert.deepEqual(search[0],search[1]);return {reading:results,search:search[0]};
}
const aggregates=[];
try{
 for(const c of cases){
  const staticRoot=path.join(work,c.name,'ssg/dist-docs'),dynamicRoot=path.join(work,c.name,'ssr');
  await assert.rejects(stat(path.join(dynamicRoot,'dist-docs')),{code:'ENOENT'});
  const rows=await inventory(staticRoot);
  const source=(await inventory(dynamicRoot)).filter(r=>!r.name.startsWith('node_modules/'));
  // Exact full output comparison, including non-public markers. Independent
  // source folder contains no prebuilt HTML; the instrumented snapshot uses
  // the exact production layout function for every reading page.
  if(!production){
  const {researchSnapshot}=await import(pathToFileURL(path.join(packageDir,'src/research-snapshot.mjs')));
  const cfg=(await import(pathToFileURL(path.join(dynamicRoot,'lume.config.mjs')))).default;
  const snapshot=await researchSnapshot(cfg,dynamicRoot);
  assert.equal(rows.length,snapshot.reading.size+snapshot.shared.size);
  for(const r of rows){const body=snapshot.reading.has(r.name)?snapshot.reading.get(r.name)():snapshot.shared.get(r.name);assert.ok(body,r.name);assert.equal(sha(body),r.sha,r.name);}
  }
  await assert.rejects(stat(path.join(dynamicRoot,'dist-docs')),{code:'ENOENT'});
  const a=await open(c,'ssg'),b=await open(c,'ssr');
  try{
    const proof=await parity(c,a,b,rows);
    const before=await metrics(b);
    const browserResult=await browserProbe(c,a,b,rows);
    const after=await metrics(b);if(!production)assert.ok(after.rendered>before.rendered);
    aggregates.push({case:c,fullFiles:rows.length,reading:proof.reading,staticBytes:rows.reduce((s,r)=>s+r.bytes,0),sourceBytes:source.reduce((s,r)=>s+r.bytes,0),staticStartup:a.ready,ssrStartup:b.ready,proof,browser:browserResult,afterMetrics:{ssg:await metrics(a),ssr:after}});
    console.error(c.name,'PASS',rows.length);
  }finally{await stop(a);await stop(b);}
 }
}finally{await browser.close();for(const c of children)c.kill();}
console.log(JSON.stringify({node:process.version,browser:browser.version(),...(production?{mode:'installed serve'}:{}),cases:aggregates},null,2));
