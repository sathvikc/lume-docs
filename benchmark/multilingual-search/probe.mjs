import assert from 'node:assert/strict';
import {readFile,readdir,mkdir,cp} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gzipSync,brotliCompressSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {createServer} from 'node:http';
const product=process.env.LUME_MULTILINGUAL_PRODUCT==='1';
const [corpus,work,oldPkg,newPkg,pw,chrome]=process.argv.slice(2).map(p=>path.resolve(p)),queries=JSON.parse(await readFile(new URL('queries.json',import.meta.url)));
const {chromium}=await import(pathToFileURL(pw)),browser=await chromium.launch({executablePath:chrome,chromiumSandbox:true});
const sha=b=>createHash('sha256').update(b).digest('hex'),sizes=b=>({raw:b.length,gzip:gzipSync(b).length,brotli:brotliCompressSync(b).length});
async function files(root,rel=''){const map=new Map();async function walk(dir,pre){for(const e of(await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const full=path.join(dir,e.name),name=pre+e.name;if(e.isDirectory())await walk(full,name+'/');else map.set(name,await readFile(full));}}await walk(root,rel);return map;}
const modes=['title','body','words'],langPath=(lang,mode)=>lang.toLowerCase()+'-'+mode,rows=[],inventories=[],browserChecks=[],transfer=[];
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.txt':'text/plain','.png':'image/png'};
const publicRoute=(base,file)=>base+(file.endsWith('index.html')?file.slice(0,-10):file);
async function host(base,map,encoding='gzip'){
 const server=createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(!u.pathname.startsWith(base)){res.writeHead(404);res.end();return;}const rel=u.pathname.slice(base.length),name=!rel||rel.endsWith('/')?rel+'index.html':rel,b=map.get(name);if(!b){res.writeHead(404);res.end();return;}const ext=path.extname(name),packed=encoding==='br'?brotliCompressSync(b):gzipSync(b);const hdr={'Content-Type':mime[ext]??'application/octet-stream','Content-Encoding':encoding,'Content-Length':packed.length,'Cache-Control':ext==='.html'?'no-store':'public,max-age=60'};res.writeHead(200,hdr);res.end(req.method==='HEAD'?undefined:packed);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));return{url:'http://127.0.0.1:'+server.address().port+base,close:()=>new Promise(r=>{server.closeAllConnections();server.close(r);})};
}
const hitList=p=>p.locator('#search-results > li:not([hidden])').evaluateAll(ns=>ns.map(n=>({href:n.querySelector('a').getAttribute('href'),heading:n.querySelector('span')?.textContent.replace(/^› /,'')??'',label:n.textContent})));
const resource=p=>p.evaluate(()=>performance.getEntriesByType('resource').map(e=>({path:new URL(e.name).pathname,transferSize:e.transferSize,encodedBodySize:e.encodedBodySize,decodedBodySize:e.decodedBodySize})));
const afterFrames=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
try{
 for(const [mount,base] of [['root','/'],['sub','/project/']]){
  const snapshots=[];
  for(const [variant,pkg] of [['baseline',oldPkg],['candidate',newPkg]]){
   const {build,serve,check}=await import(pathToFileURL(path.join(pkg,'src/index.js'))),root=path.join(work,mount,variant);await mkdir(root,{recursive:true});
   await cp(path.join(corpus,mount),root,{recursive:true});const config=(await import(pathToFileURL(path.join(root,'lume.config.mjs')))).default;
   const checkStart=performance.now();const checked=await check(config,root),checkMs=performance.now()-checkStart,t=performance.now();const built=await build(config,root),buildMs=performance.now()-t;
   const map=await files(path.join(root,'dist-docs'));snapshots.push(map);
   const filesMeta=[...map].map(([name,b])=>({name,sha:sha(b),...sizes(b)}));inventories.push({base,variant,checked,built:{pages:built.pages,assets:built.assets},checkMs,buildMs,files:filesMeta});
   const native=await serve(config,root,{port:0,prerender:['/ar-words/structs/']});
   try{
    for(const [name,b] of map){if(name.startsWith('.'))continue;const u=new URL(native.url);u.pathname=publicRoute(base,name);const res=await fetch(u);assert.equal(res.status,name==='404.html'?404:200,name);assert.deepEqual(Buffer.from(await res.arrayBuffer()),b,name);const head=await fetch(u,{method:'HEAD'});assert.equal(head.status,res.status);assert.equal(head.headers.get('content-length'),String(b.length));assert.equal((await head.arrayBuffer()).byteLength,0);}
   }finally{await native.close();}
   const hosted=await host(base,map);
   try{
    for(const lang of ['ja','zh-CN','ar'])for(const mode of modes){
     // Baseline every mode; candidate only word mode because its experimental
     // fallback is deliberately gated to Arabic words. Other word locales are controls.
     if(variant==='candidate'&&mode!=='words')continue;
     const scope=langPath(lang,mode),url=hosted.url+scope+'/_search/',ctx=await browser.newContext({viewport:{width:lang==='ar'?320:1280,height:800}}),p=await ctx.newPage(),errors=[],outside=[],requests=[];
     p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{requests.push(r.url());if(!r.url().startsWith(new URL(hosted.url).origin+'/'))outside.push(r.url());});
     await p.goto(url);const all=await hitList(p),input=p.locator('#search-query'),clear=p.locator('#search-clear');assert.ok(await input.isVisible());assert.ok(all.length>10);
     assert.equal(await p.locator('html').getAttribute('lang'),lang);assert.equal(await p.locator('html').getAttribute('dir'),lang==='ar'?'rtl':'ltr');
     const pre=await resource(p);const cdp=await ctx.newCDPSession(p);await cdp.send('Performance.enable');const before=await cdp.send('Performance.getMetrics');
     const initialRequests=requests.length;
     for(const q of queries.filter(q=>q.lang===lang)){
      const start=performance.now();await input.fill(q.q);await afterFrames(p);const hits=await hitList(p),wallMs=performance.now()-start;
      const match=h=>h.href.startsWith(base+scope+'/'+q.page+'/')&&(!q.heading||h.heading===q.heading);
      if(q.page)assert.ok(all.some(match),JSON.stringify(q));
      const index=hits.findIndex(match);assert.ok(hits.every(h=>h.href.startsWith(base+scope+'/')));
      rows.push({base,variant,mode,...q,count:hits.length,rank:index>=0?index+1:null,top:hits.slice(0,5),all:hits.map(h=>[h.href,h.heading]),wallMs});
      await clear.click();await afterFrames(p);assert.deepEqual(await hitList(p),all);assert.equal(await input.evaluate(e=>e===document.activeElement),true);
     }
     assert.equal(requests.length,initialRequests,'query unexpectedly fetched a resource');const after=await cdp.send('Performance.getMetrics');
     const metrics=k=>({before:before.metrics.find(x=>x.name===k)?.value,after:after.metrics.find(x=>x.name===k)?.value});
     const query=queries.find(q=>q.lang===lang&&q.page);await input.fill(query.q);await afterFrames(p);
     // If this judged task is a hit, follow a real keyboard result and Back.
     const hits=await hitList(p);let history=false;if(hits.length){const link=p.locator('#search-results > li:not([hidden]) a').first();const href=await link.getAttribute('href');await link.focus();await link.press('Enter');await p.waitForURL('**'+href);await p.locator('article').waitFor();assert.equal(await p.locator('script').count(),0);await p.goBack();await input.waitFor();await afterFrames(p);assert.equal(await input.inputValue(),query.q);history=true;}
     assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);browserChecks.push({base,variant,lang,mode,entries:all.length,history,queryRequests:0,resources:pre,metrics:{TaskDuration:metrics('TaskDuration'),JSHeapUsedSize:metrics('JSHeapUsedSize'),LayoutDuration:metrics('LayoutDuration')},keyboard:true});
     await ctx.close();
    }
    // Native JS-off static index, across all three word-language scopes.
    for(const lang of ['ja','zh-CN','ar']){
     const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:800}}),p=await ctx.newPage(),scope=langPath(lang,'words');await p.goto(hosted.url+scope+'/_search/');assert.equal(await p.locator('#search-controls').isVisible(),false);const links=await hitList(p);assert.ok(links.length>10);const first=p.locator('#search-results li a').first();await first.focus();await first.press('Enter');await p.locator('article').waitFor();assert.equal(await p.locator('script').count(),0);browserChecks.push({base,variant,lang,mode:'words',noJS:true,entries:links.length});await ctx.close();
    }
    // Version-isolation negative: archived scope deliberately lacks Enum/match.
    const ctx=await browser.newContext(),p=await ctx.newPage();await p.goto(hosted.url+'ar-archive/_search/');await p.locator('#search-query').fill('match::@@@');await afterFrames(p);assert.equal((await hitList(p)).length,0);await p.locator('#search-clear').click();assert.ok((await hitList(p)).every(h=>h.href.startsWith(base+'ar-archive/')));await ctx.close();
   }finally{await hosted.close();}
   // Actual cold precompressed transfer for words and a warm same-scope
   // revisit, on cacheable local static hosting. Both actual gzip and br.
   for(const encoding of ['gzip','br']){
    const h=await host(base,map,encoding);
    try{for(const lang of ['ja','zh-CN','ar']){
     const ctx=await browser.newContext(),p=await ctx.newPage(),url=h.url+langPath(lang,'words')+'/_search/';const nav=()=>p.evaluate(()=>performance.getEntriesByType('navigation').map(e=>({transferSize:e.transferSize,encodedBodySize:e.encodedBodySize,decodedBodySize:e.decodedBodySize})));
     await p.goto(url);const cold={html:await nav(),resources:await resource(p)};await p.goto(h.url+langPath(lang,'words')+'/');await p.goto(url);const warm={html:await nav(),resources:await resource(p)};transfer.push({base,variant,lang,encoding,cold,warm});await ctx.close();
    }}finally{await h.close();}
   }
  }
  const [old,next]=snapshots;
  if(process.env.LUME_MULTILINGUAL_CORRECTION==='1'){
   assert.deepEqual([...old.keys()],[...next.keys()]);
   for(const [file,bytes] of old){
    if(file==='_lume/search-body-words-ar-localized.js')assert.notDeepEqual(next.get(file),bytes,file);
    else assert.deepEqual(next.get(file),bytes,file);
   }
  }else if(product){
   assert.deepEqual([...next.keys()].filter(k=>!old.has(k)),['_lume/search-body-words-ar-localized.js']);
   for(const [file,bytes] of old){
    if(file==='ar-words/_search/index.html'||file==='ar-archive/_search/index.html'){
     assert.equal(next.get(file).toString(),bytes.toString().replace('search-body-words-localized.js','search-body-words-ar-localized.js'),file);
    }else assert.deepEqual(next.get(file),bytes,file);
   }
  }else{
   assert.deepEqual([...old.keys()],[...next.keys()]);
   for(const [file,bytes] of old){if(!file.startsWith('_lume/search')||!file.endsWith('.js'))assert.deepEqual(next.get(file),bytes,file);}
  }
 }
}finally{await browser.close();}
console.log(JSON.stringify({browser:browser.version(),node:process.version,icu:process.versions.icu,rows,inventories,browserChecks,transfer},null,2));
