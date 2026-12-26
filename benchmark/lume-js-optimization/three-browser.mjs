// Three installed revisions, same instrumentation as the historical two-way probe.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {serve} from '../lume-js-dogfood/server.mjs';
const [work,playwright,chrome,axe]=process.argv.slice(2,6).map(p=>path.resolve(p));
const [selector,kind='timing']=process.argv.slice(6);
const cases=JSON.parse(await readFile(path.join(work,'cases.json'),'utf8')),c=cases.find(x=>x.dir===selector);assert.ok(c);
const {chromium}=await import(pathToFileURL(playwright).href);
const browser=await chromium.launch({executablePath:chrome,headless:true,chromiumSandbox:true});
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex'),versions=['prior','baseline','candidate'];
const routes=[
 {route:'docs/_search/',queries:['repeat()','repeat','setup','not found','<object data>','']},
 {route:'docs/next/_search/',queries:['computed','state','computed watch','not found','<script>','']},
 {route:'docs/2.6/_search/',queries:['state()','state','repeat','not found','<script>','']}
];
const metrics=async session=>Object.fromEntries((await session.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
const payload=async page=>page.evaluate(()=>({
 nav:performance.getEntriesByType('navigation').map(({type,transferSize,encodedBodySize,decodedBodySize,domContentLoadedEventEnd,duration,responseEnd})=>({type,transferSize,encodedBodySize,decodedBodySize,domContentLoadedEventEnd,duration,responseEnd}))[0],
 resources:performance.getEntriesByType('resource').map(({name,initiatorType,transferSize,encodedBodySize,decodedBodySize})=>({path:new URL(name).pathname,initiatorType,transferSize,encodedBodySize,decodedBodySize}))
}));
async function openPage(context,origin,url){
 const page=await context.newPage(),outside=[],errors=[],consoleMessages=[];
 page.on('request',r=>{if(!r.url().startsWith(origin+'/'))outside.push(r.url());});page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(['warning','error'].includes(m.type()))consoleMessages.push(m.text());});
 await page.goto(url);return {page,outside,errors,consoleMessages};
}
async function runSearch(server,spec,version,rep){
 const context=await browser.newContext({viewport:{width:320,height:800}});
 await context.addInitScript(()=>{
  document.addEventListener('readystatechange',()=>{
   if(document.readyState==='interactive'){
    const list=document.getElementById('search-results');
    if(list){window.__initialRows=[...list.children];window.__initialSet=new Set(window.__initialRows);window.__mutations={child:0,hidden:0};
     window.__watchRows=new MutationObserver(records=>{for(const r of records){if(r.type==='childList')window.__mutations.child+=r.addedNodes.length+r.removedNodes.length;else window.__mutations.hidden++;}});
     window.__watchRows.observe(list,{childList:true,attributes:true,subtree:true,attributeFilter:['hidden']});
    }
   }
  });
 });
 const {page,outside,errors,consoleMessages}=await openPage(context,server.origin,server.origin+c.base+spec.route);
 const session=await context.newCDPSession(page);await session.send('Performance.enable');
 try{
  await page.locator('#search-controls').waitFor({state:'visible'});
  const initial=await payload(page),before=await metrics(session),queries=[];
  const original=await page.evaluate(()=>{const list=document.getElementById('search-results');return {rows:list.children.length,identity:window.__initialRows.every((n,i)=>list.children[i]===n),mutations:window.__mutations};});
  assert.ok(original.identity);assert.equal(original.rows,await page.locator('#search-results li').count());
  for(const q of spec.queries){
   const result=await page.evaluate(async(q)=>{
    const input=document.getElementById('search-query'),list=document.getElementById('search-results');
    const a=performance.now();input.value=q;input.dispatchEvent(new Event('input',{bubbles:true}));const b=performance.now();document.documentElement.getBoundingClientRect();const c=performance.now();
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const d=performance.now();
    const nodes=[...list.children],rows=nodes.map(n=>[n.querySelector('a').getAttribute('href'),n.hidden]);
    return {q,handlerMs:b-a,layoutMs:c-a,twoFrameMs:d-a,rows,status:document.getElementById('search-status').textContent,sameNodes:nodes.length===window.__initialRows.length&&nodes.every(n=>window.__initialSet.has(n)),mutations:window.__mutations};
   },q);
   assert.ok(result.sameNodes);const visible=result.rows.filter(r=>!r[1]);
   queries.push({...result,rows:undefined,count:visible.length,first:visible[0]?.[0]??null,hash:sha(result.rows)});
  }
  const after=await metrics(session);
  const cdp={heapBefore:before.JSHeapUsedSize,heapAfter:after.JSHeapUsedSize,jsHeapTotalAfter:after.JSHeapTotalSize,nodes:after.Nodes,taskSeconds:after.TaskDuration,scriptSeconds:after.ScriptDuration,layoutSeconds:after.LayoutDuration};
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);assert.deepEqual(consoleMessages,[]);return {version,rep,route:spec.route,original,initial,queries,cdp,consoleMessages};
 }finally{await context.close();}
}
const rows=[];
try{
 if(kind==='timing'){
  const servers={};for(const v of versions)servers[v]=await serve(path.join(work,c.dir,v,'dist-docs'),c.base);
  const specs=c.entries?c.entries.map(entry=>({route:entry.slice(1)+'_search/',queries:['json','json.dumps','str','async','not found','']})):routes;
  try{
   for(let rep=0;rep<3;rep++)for(const v of [...versions.slice(rep),...versions.slice(0,rep)])for(const spec of specs)rows.push(await runSearch(servers[v],spec,v,rep));
   for(const a of rows.filter(r=>r.version==='baseline')){
    for(const v of ['prior','candidate']){const b=rows.find(r=>r.version===v&&r.rep===a.rep&&r.route===a.route);assert.equal(a.original.rows,b.original.rows);
    assert.deepEqual(a.queries.map(r=>[r.q,r.count,r.first,r.hash,r.status]),b.queries.map(r=>[r.q,r.count,r.first,r.hash,r.status]));}
   }
  }finally{for(const v of versions)await servers[v].close();}
 }else throw Error('Only timing is supported by this three-way probe');
}finally{await browser.close();}
console.log(JSON.stringify({browser:browser.version(),case:c,kind,rows},null,2));
