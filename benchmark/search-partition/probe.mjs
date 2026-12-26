import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat,writeFile,readdir} from 'node:fs/promises';
import {resolve,join,extname} from 'node:path';
import {gzipSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
const [stage,chrome,pw,mount,out]=process.argv.slice(2);
const root=resolve(stage),base=mount==='root'?'/':'/project/';
const {chromium}=await import(pathToFileURL(resolve(pw)));
const queries=[
 ['Coroutines and Tasks','library/asyncio-task/'],
 ['task cancellation','library/asyncio-task/'],
 ['pathlib','library/pathlib/'],
 ['socket','library/socket/'],
 ['threading','library/threading/'],
 ['contextlib','library/contextlib/'],
 ['sqlite3','library/sqlite3/'],
 ['itertools','library/itertools/'],
 ['json','library/json/'],
 ['compound statements','reference/compound_stmts/'],
 ['zz-lume-no-match',null],
 ['a',null],['as',null],['asy',null],['asyn',null],['async',null],['asyncio',null],
 ['ＡＳＹＮＣＩＯ',null],['',null]
];
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm'};
let transfers=[];
const server=createServer(async(req,res)=>{
 try{
  const p=new URL(req.url,'http://localhost').pathname;
  if(!p.startsWith(base))throw Error();
  let file=resolve(root,p.slice(base.length));
  if(!file.startsWith(root+'/')&&file!==root)throw Error();
  if((await stat(file)).isDirectory())file=join(file,'index.html');
  let body=await readFile(file);
  const typ=mime[extname(file)]??'application/octet-stream',headers={'content-type':typ};
  // Controlled static host, gzip text HTML/JS/CSS/JSON. Pagefind binary format
  // is left untouched, no network simulation or production-host claim.
  if(typ.startsWith('text/')||typ==='application/json'){body=gzipSync(body);headers['content-encoding']='gzip';}
  headers['content-length']=String(body.length);
  transfers.push({p,bytes:body.length});res.writeHead(200,headers);res.end(body);
 }catch{res.writeHead(404);res.end('Not found');}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:resolve(chrome),chromiumSandbox:true});
const report={base,queries,scopes:{}};
try{
for(const scope of ['py3140','py3130']){
 const url=origin+base+scope+'/',receipt=report.scopes[scope]={};
 const nojs=await browser.newContext({viewport:{width:320,height:800},javaScriptEnabled:false});
 const p=await nojs.newPage();await p.goto(url+'full-search.html');
 assert(await p.locator('#controls').isHidden());await p.locator('a').focus();await p.keyboard.press('Enter');await p.waitForURL(url+'_search/');
 const first=p.locator('#search-results a').first();assert(await first.isVisible());const href=await first.getAttribute('href');await first.focus();await p.keyboard.press('Enter');await p.waitForURL(origin+href);await nojs.close();
 for(let round=0;round<3;round++){
 for(const mode of round%2?['pagefind','native']:['native','pagefind']){
  const ctx=await browser.newContext({viewport:{width:320,height:800}});
  try{
   await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
   const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
   transfers=[];const start=performance.now();
   await page.goto(url+(mode==='native'?'_search/':'full-search.html'));
   const input=page.locator(mode==='native'?'#search-query':'#query'),clear=page.locator(mode==='native'?'#search-clear':'#clear');
   await input.waitFor({state:'visible'});
   const ready=performance.now()-start,bytesReady=transfers.reduce((n,r)=>n+r.bytes,0);
   const steps=[];
   for(const [q,target] of queries){
    const begin=performance.now();
    if(q)await input.fill(q);else await clear.click();
    if(mode==='pagefind'&&q)await page.waitForFunction(q=>document.querySelector('#status').dataset.complete===q||document.querySelector('#status').dataset.complete==='error',q);
    const data=await page.evaluate(async mode=>{
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
     const status=document.querySelector(mode==='native'?'#search-status':'#status').textContent;
     const rows=mode==='native'?[...document.querySelectorAll('#search-results li:not([hidden])')].slice(0,5):[...document.querySelectorAll('#results>li')];
     return {status,links:rows.map(row=>[...row.querySelectorAll('a')].map(a=>a.getAttribute('href'))),wide:document.documentElement.scrollWidth>innerWidth};
    },mode);
    const elapsed=performance.now()-begin;
    assert(!data.status.includes('unavailable'),JSON.stringify(data));
    const links=data.links.flat();
    for(const href of links){
     const u=new URL(href,origin);assert(u.origin===origin&&u.pathname.startsWith(base+scope+'/'),href);
     const file=join(root,u.pathname.slice(base.length),'index.html');
     const html=await readFile(file,'utf8');
     if(u.hash)assert(html.includes('id="'+decodeURIComponent(u.hash.slice(1))+'"'),href);
    }
    steps.push({q,elapsed,hit:target?links.some(h=>new URL(h,origin).pathname===base+scope+'/'+target):null,...data,bytes:transfers.reduce((n,r)=>n+r.bytes,0)});
   }
   assert(await input.evaluate(e=>e===document.activeElement));
   // Rapid typing followed by immediate clear while a request may still run.
   if(mode==='pagefind'){
     await page.evaluate(()=>{const i=document.querySelector('#query');i.value='pattern matching';i.dispatchEvent(new Event('input'));i.value='socket';i.dispatchEvent(new Event('input'));document.querySelector('#clear').click();});
     await page.waitForTimeout(800);
     assert(await page.locator('#status').textContent()==='Enter a term');assert(await page.locator('#results>li').count()===0);
     await input.fill('Coroutines and Tasks');await page.waitForFunction(()=>document.querySelector('#status').dataset.complete==='Coroutines and Tasks');
     const a=page.locator('#results a').first(),dest=await a.getAttribute('href');await a.focus();await page.keyboard.press('Enter');await page.waitForURL(origin+dest);
   }
   assert(!errors.length,errors.join(';'));
   receipt[mode]??=[];receipt[mode].push({ready,bytesReady,steps,firstVisible:ready+steps[0].elapsed,firstBytes:steps[0].bytes,requests:transfers.length});
   console.log(scope,mode,round,JSON.stringify({ready,firstBytes:steps[0].bytes,hit:steps.filter(s=>s.hit).length,first:steps[0].elapsed}));
  }finally{await ctx.close();}
 }
 }
}
await writeFile(out,JSON.stringify(report,null,2));
}finally{await browser.close();await new Promise(r=>server.close(r));}
