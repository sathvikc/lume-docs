// Disposable benchmark. Selected public articles are extracted from genuine
// installed Lume Docs static outputs. No generator or runtime modifications.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,readdir} from 'node:fs/promises';
import {gzipSync,brotliCompressSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const [work,pkg,pw,chrome,axe]=process.argv.slice(2).map(p=>path.resolve(p));
const {chromium}=await import(pathToFileURL(pw)),{serve}=await import(pathToFileURL(path.join(pkg,'src/index.js')));
const browser=await chromium.launch({executablePath:chrome,headless:true,chromiumSandbox:true});
const sha=x=>createHash('sha256').update(x).digest('hex'),sz=b=>({identity:b.length,gzip:gzipSync(b).length,brotli:brotliCompressSync(b).length});
const viewer=await readFile(new URL('./viewer.js',import.meta.url)),runtime=await readFile(path.join(pkg,'vendor/lume-js/lume.global.js'));
const css=Buffer.from('html{font:16px/1.55 system-ui;color:#1f2937;background:#fff}body{max-width:860px;padding:1rem;margin:auto}nav{display:flex;flex-wrap:wrap;gap:.8rem}a{color:#075985}pre,table{max-width:100%;overflow:auto}pre{background:#f3f4f6;padding:1rem}a:focus-visible,pre:focus-visible{outline:3px solid #b45309}#status:empty{display:none}');
const escape=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.txt':'text/plain','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.pdf':'application/pdf'};
const csp="default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";
async function inventory(root,base,rel=''){
 const files=new Map();for(const e of await readdir(path.join(root,rel),{withFileTypes:true})){
  if(e.name.startsWith('.'))continue;
  const name=rel+e.name;
  if(e.isDirectory())for(const [k,v] of await inventory(root,base,name+'/'))files.set(k,v);
  else {const b=await readFile(path.join(root,name));files.set(base+(name.endsWith('index.html')?name.slice(0,-10):name),{body:b,type:mime[path.extname(name)]??'application/octet-stream'});}
 }return files;
}
async function fixed(map,{cache=true,policy=false,mutate,precompress=[]}={}){
 const variants=new Map();
 for(const route of precompress){const body=map.get(route)?.body;if(body)variants.set(route,{body,gzip:gzipSync(body),br:brotliCompressSync(body)});}
 const log=[],server=createServer((req,res)=>{
  const route=req.url.split('?')[0],value=map.get(route);
  if(!value||!['GET','HEAD'].includes(req.method)){res.writeHead(404,{'Content-Type':'text/plain'});res.end('Not found');return;}
  const body=mutate?.(route,value.body)??value.body,enc=req.headers['accept-encoding']?.includes('br')?'br':req.headers['accept-encoding']?.includes('gzip')?'gzip':'identity';
  const cached=variants.get(route);
  const b=enc==='br'?(cached?.br??brotliCompressSync(body)):enc==='gzip'?(cached?.gzip??gzipSync(body)):body;
  const s=cached?{identity:cached.body.length,gzip:cached.gzip.length,brotli:cached.br.length}:sz(body);
  log.push({route,type:value.type,encoding:enc,bodyBytes:b.length,...s});
  res.writeHead(200,{'Content-Type':value.type,'Content-Length':b.length,'Cache-Control':cache?'public,max-age=3600':'no-store','X-Content-Type-Options':'nosniff','Vary':'Accept-Encoding',...(enc==='identity'?{}:{'Content-Encoding':enc}),...(policy?{'Content-Security-Policy':csp}:{})});res.end(req.method==='HEAD'?undefined:b);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 return {origin:'http://127.0.0.1:'+server.address().port,log,close:()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);})};
}
async function extract(ctx,body){
 const p=await ctx.newPage();
 try{return await p.evaluate(html=>{
  const doc=new DOMParser().parseFromString(html,'text/html'),article=doc.querySelector('main article');
  if(!article)throw Error('no article');
  const tree=n=>n.nodeType===3?n.data:n.nodeType===1?[n.localName,[...n.attributes].map(a=>[a.name,a.value]),[...n.childNodes].filter(c=>c.nodeType===1||c.nodeType===3).map(tree)]:null;
  return {title:doc.title,lang:doc.documentElement.lang,dir:doc.documentElement.dir,canonical:doc.querySelector('[rel=canonical]')?.href,article:tree(article),html:article.outerHTML,ids:[...article.querySelectorAll('[id]')].map(a=>a.id),links:[...article.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')),text:article.textContent};
 },body.toString());}finally{await p.close();}
}
function shell(c,p,pages,csr){
 const nav=pages.map((x,i)=>'<a href="'+escape(x.route)+'"'+(csr?' data-payload="'+escape(c.base+'_viewer/p'+i+'.json')+'"':x.route===p.route?' aria-current="page"':'')+'>'+escape(x.title)+'</a>').join('');
 return Buffer.from('<!doctype html><html lang="'+escape(p.lang)+'"'+(p.dir?' dir="'+p.dir+'"':'')+'><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="robots" content="noindex"><title>'+escape(csr?'Documentation viewer':p.title)+'</title><link rel="stylesheet" href="'+c.base+'_viewer/viewer.css"><body><a href="#content">Skip to content</a><nav aria-label="Documentation">'+nav+'</nav><p id="status" role="status" aria-live="polite" data-bind="status">'+(csr?'Loading documentation…':'')+'</p><main id="content"'+(csr?'':' data-ready="'+escape(p.route)+'"')+'>'+(csr?'':p.html)+'</main>'+(csr?'<noscript>JavaScript is required for this viewer.</noscript><script src="'+c.base+'_viewer/lume.js"></script><script src="'+c.base+'_viewer/viewer.js"></script>':'')+'</body></html>');
}
function summary(rows){return rows.reduce((a,r)=>{for(const k of ['identity','gzip','brotli','bodyBytes'])a[k]+=r[k];a.requests++;return a;},{requests:0,identity:0,gzip:0,brotli:0,bodyBytes:0});}
const metrics=async cdp=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.filter(m=>['TaskDuration','ScriptDuration','JSHeapUsedSize','Nodes'].includes(m.name)).map(m=>[m.name,m.value]));
async function walk(c,mode,server,pages,map,rep){
 const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage(),errors=[],external=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text());});
 page.on('request',r=>{if(!r.url().startsWith(server.origin+'/'))external.push(r.url());});
 const cdp=await context.newCDPSession(page);await cdp.send('Performance.enable');await cdp.send('Network.enable');
 const records=new Map();
 cdp.on('Network.responseReceived',e=>{if(e.response.url.startsWith(server.origin+'/'))records.set(e.requestId,{route:new URL(e.response.url).pathname,cache:!!(records.get(e.requestId)?.cache||e.response.fromDiskCache||e.response.fromPrefetchCache||e.response.fromServiceWorker),status:e.response.status});});
 cdp.on('Network.requestServedFromCache',e=>{const v=records.get(e.requestId);if(v)v.cache=true;else records.set(e.requestId,{cache:true});});
 cdp.on('Network.loadingFinished',e=>{const v=records.get(e.requestId);if(v?.route){v.encodedDataLength=e.encodedDataLength;requests.push(v);}});
 const rows=[],initial=await metrics(cdp),startAll=performance.now();let offset=server.log?.length??0;
 try{
  for(let round=0;round<2;round++)for(const [i,p] of pages.entries()){
   const start=performance.now();
   if(mode==='csr'||mode==='mini-static'){
    if(round===0&&i===0)await page.goto(server.origin+p.route);
    else await page.locator('nav a[href="'+p.route+'"]').click();
   }else await page.goto(server.origin+p.route);
   await page.waitForURL(server.origin+p.route);
   await page.locator('main article h1').waitFor();
   if(mode==='csr')await page.locator('main[data-ready="'+p.route+'"]').waitFor();
   assert.equal(await page.title(),p.title);assert.equal(await page.locator('html').getAttribute('lang'),p.lang);assert.equal((await page.locator('html').getAttribute('dir'))??'',p.dir);
   const copyControls=await page.locator('main article .lume-copy-controls').count();
   const actual=await page.locator('main article').evaluate(el=>{const clone=el.cloneNode(true);clone.querySelectorAll('.lume-copy-controls').forEach(x=>x.remove());return {text:clone.textContent,ids:[...clone.querySelectorAll('[id]')].map(x=>x.id),links:[...clone.querySelectorAll('a[href]')].map(x=>x.getAttribute('href'))};});
   assert.deepEqual(actual,{text:p.text,ids:p.ids,links:p.links});
   const elapsed=performance.now()-start;await page.waitForLoadState('load');
   const received=server.log?.slice(offset)??null;if(received)offset=server.log.length;
   rows.push({round,route:p.route,elapsedMs:elapsed,copyControls,body:received?summary(received):null,resources:received,metrics:await metrics(cdp)});
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  return {case:c.name,mode,rep,rows,requests,initial,end:await metrics(cdp),wallMs:performance.now()-startAll};
 }finally{await context.close();}
}
const miniOnly=process.env.LUME_DOCS_CSR_MINI_ONLY==='1';
const controlsOnly=process.env.LUME_DOCS_CSR_CONTROLS_ONLY==='1';
const cases=JSON.parse(await readFile(path.join(work,'cases.json'),'utf8')).filter(c=>['historical','locales'].includes(c.mode));
const result=[],control=[];
try{
 for(const c of cases){
  const root=path.join(work,c.name,'ssg/dist-docs'),source=path.join(work,c.name,'ssr'),full=await inventory(root,c.base),ctx=await browser.newContext({javaScriptEnabled:true});
  const suffixes=c.mode==='historical'?['docs/api/core/state/','docs/api/core/effect/','docs/2.6/api/core/state/','docs/next/api/core/state/']:['ja/','ar/'];
  const pages=[];for(const s of suffixes){const route=c.base+s;pages.push({route,...await extract(ctx,full.get(route).body)});}await ctx.close();
  const mini=new Map(full),csr=new Map(full);
  for(const m of [mini,csr])m.set(c.base+'_viewer/viewer.css',{body:css,type:mime['.css']});
  csr.set(c.base+'_viewer/lume.js',{body:runtime,type:mime['.js']});csr.set(c.base+'_viewer/viewer.js',{body:viewer,type:mime['.js']});
  for(const [i,p] of pages.entries()){
   mini.set(p.route,{body:shell(c,p,pages,false),type:mime['.html']});
   csr.set(p.route,{body:shell(c,p,pages,true),type:mime['.html']});
   csr.set(c.base+'_viewer/p'+i+'.json',{body:Buffer.from(JSON.stringify({route:p.route,title:p.title,lang:p.lang,dir:p.dir,article:p.article})),type:mime['.json']});
  }
  const cfg=(await import(pathToFileURL(path.join(source,'lume.config.mjs')))).default;
  const handles=[];
  const create=async mode=>{
   if(mode==='full-ssr'||mode==='full-hybrid'){const h=await serve(cfg,source,{port:0,prerender:mode==='full-hybrid'?pages.slice(0,1).map(p=>p.route.slice(c.base.length-1)):[]});return {origin:new URL(h.url).origin,close:h.close};}
   return fixed(mode==='full-static'?full:mode==='mini-static'?mini:csr,{policy:mode!=='full-static',precompress:miniOnly?[...pages.map(p=>p.route),...Array.from({length:pages.length},(_,i)=>c.base+'_viewer/p'+i+'.json'),...['viewer.css','viewer.js','lume.js'].map(x=>c.base+'_viewer/'+x)]:[]});
  };
  // Equal mini viewer shell/deploy asset scope: no rest-of-site duplication
  // counted as viewer; full current site remains a separate context baseline.
  const sizes={fullRoutes:pages.map(p=>[p.route,sz(full.get(p.route).body)]),miniRoutes:pages.map(p=>[p.route,sz(mini.get(p.route).body)]),csrRoutes:pages.map(p=>[p.route,sz(csr.get(p.route).body)]),payloads:pages.map((_,i)=>sz(csr.get(c.base+'_viewer/p'+i+'.json').body)),css:sz(css),runtime:sz(runtime),viewer:sz(viewer)};
  const row={case:c.name,base:c.base,selected:pages.map(p=>p.route),sizes,walks:[]};
  for(let rep=0;rep<(controlsOnly?0:3);rep++){
   const order=miniOnly?['mini-static','csr']:['mini-static','csr','full-static','full-ssr','full-hybrid'];
   if(miniOnly&&rep===2)order.reverse();
   const rotation=rep%order.length;
   for(const mode of [...order.slice(rotation),...order.slice(0,rotation)]){
    const server=await create(mode);try{row.walks.push(await walk(c,mode,server,pages,mode==='mini-static'?mini:mode==='csr'?csr:full,rep));}finally{await server.close();}
   }
  }
  // No-JS is explicitly absent in CSR; static viewer remains fully readable.
  for(const mode of ['mini-static','csr']){
   const server=await create(mode);
   try{
    const context=await browser.newContext({javaScriptEnabled:false}),p=await context.newPage(),r=await p.goto(server.origin+pages[0].route);
    assert.equal(r.status(),200);assert.equal(await p.locator('main article').count(),mode==='csr'?0:1);
    if(mode==='csr')assert.match(await p.locator('noscript').innerText(),/JavaScript is required/);
    await context.close();
   }finally{await server.close();}
  }
  const server=await create('csr');
  try{
   const context=await browser.newContext({viewport:{width:390,height:844}});await context.addInitScript({path:axe});const p=await context.newPage();
   const first=pages[0],second=pages[1],hash=second.ids.find(id=>id!=='content');
   await p.goto(server.origin+first.route);await p.locator('main[data-ready="'+first.route+'"]').waitFor();
   await p.locator('nav a[href="'+second.route+'"]').focus();await p.keyboard.press('Enter');await p.locator('main[data-ready="'+second.route+'"]').waitFor();assert.equal(await p.evaluate(()=>document.activeElement.tagName),'H1');
   await p.goBack();await p.locator('main[data-ready="'+first.route+'"]').waitFor();assert.equal(await p.title(),first.title);
   await p.goForward();await p.locator('main[data-ready="'+second.route+'"]').waitFor();
   if(hash){await p.goto(server.origin+second.route+'#'+encodeURIComponent(hash));await p.locator('main[data-ready="'+second.route+'"]').waitFor();assert.equal(await p.evaluate(id=>document.getElementById(id)?.id,hash),hash);}
   const scan=await p.evaluate(async()=>await axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}));
   const missing=await p.goto(server.origin+c.base+'missing-viewer/');assert.equal(missing.status(),404);
   control.push({case:c.name,keyboardFocus:true,history:true,bookmark:hash,axeViolations:scan.violations.map(x=>x.id),axeIncomplete:scan.incomplete.map(x=>x.id),missing404:true,csrNoJSArticle:false,staticNoJSArticle:true});
   await context.close();
  }finally{await server.close();}
  // Replace one payload with active element, unsafe URL or event attribute.
  for(const attack of [['script',[],['window.__bad=1']],['a',[['href','javascript:alert(1)']],['bad']],['div',[['onclick','alert(1)']],['bad']]]){
   const altered=await fixed(csr,{policy:true,mutate:(route,body)=>route===c.base+'_viewer/p0.json'?Buffer.from(JSON.stringify({route:pages[0].route,title:pages[0].title,lang:pages[0].lang,dir:pages[0].dir,article:['article',[],[attack]]})):body});
   try{const context=await browser.newContext(),p=await context.newPage();await p.goto(altered.origin+pages[0].route);await p.getByText('Documentation unavailable.').waitFor();assert.equal(await p.locator('main article').count(),0);await context.close();}finally{await altered.close();}
  }
  control.at(-1).activePayloadRefusals=3;
  if(controlsOnly){
   const offline=[];
   for(const mode of ['mini-static','csr']){
    const viewerServer=await create(mode);
    try{
     const context=await browser.newContext(),p=await context.newPage(),first=pages[0],second=pages[1];
     try{
      await p.goto(viewerServer.origin+first.route);await p.locator('main[data-ready="'+first.route+'"]').waitFor();
      await p.locator('nav a[href="'+second.route+'"]').click();await p.locator('main[data-ready="'+second.route+'"]').waitFor();
      const before=viewerServer.log.length;
      await context.setOffline(true);
      let restored=false;
      try{await p.locator('nav a[href="'+first.route+'"]').click({timeout:3000});await p.locator('main[data-ready="'+first.route+'"]').waitFor({timeout:3000});restored=await p.title()===first.title;}catch{}
      await context.setOffline(false);
      offline.push({mode,warmRevisitReadable:restored,requestsWhileOffline:viewerServer.log.length-before});
     }finally{await context.close();}
    }finally{await viewerServer.close();}
   }
   control.at(-1).offlineWarmRevisit=offline;
  }
  result.push(row);console.error(c.name,'complete');
 }
}finally{await browser.close();}
console.log(JSON.stringify({node:process.version,browser:browser.version(),...(controlsOnly?{mode:'controls-only-warm-offline'}:miniOnly?{mode:'precompressed-mini-pair'}:{}),result,control},null,2));
