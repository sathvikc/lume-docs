import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {serve} from '../lume-js-dogfood/server.mjs';
const [work,playwright,chrome]=process.argv.slice(2).map(p=>path.resolve(p));
const {chromium}=await import(pathToFileURL(playwright));
const browser=await chromium.launch({executablePath:chrome,headless:true,chromiumSandbox:true});
const output=[];
try{
 for(const [mount,base] of [['root','/'],['sub','/lume-js/']]){
  for(const version of ['baseline','candidate']){
   const server=await serve(path.join(work,mount+'-search',version,'dist-docs'),base);
   try{
    for(const route of ['docs/_search/','docs/next/_search/','docs/2.6/_search/']){
     const context=await browser.newContext(),page=await context.newPage(),errors=[],outside=[];
     try{
      page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text());});
      page.on('pageerror',e=>errors.push(e.message));
      page.on('request',r=>{if(!r.url().startsWith(server.origin+'/'))outside.push(r.url());});
      await page.goto(server.origin+base+route);
      const result=await page.evaluate(async()=>{
       const list=document.querySelector('#search-results'),input=document.querySelector('#search-query'),status=document.querySelector('#search-status');
       const original=[...list.children],counts={child:0,hidden:0};
       const observer=new MutationObserver(records=>{for(const r of records){if(r.type==='childList')counts.child+=r.addedNodes.length+r.removedNodes.length;else counts.hidden++;}});
       observer.observe(list,{subtree:true,attributes:true,attributeFilter:['hidden'],childList:true});
       const rows=[];
       for(const query of ['state','STATE',' state ','ＳＴＡＴＥ','not found','NOT FOUND','']){
        counts.child=counts.hidden=0;input.value=query;input.dispatchEvent(new Event('input',{bubbles:true}));
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const children=[...list.children];
        rows.push({query,order:children.map(n=>n.querySelector('a').getAttribute('href')+' '+n.hidden),status:status.textContent,child:counts.child,hidden:counts.hidden,sameNodes:children.length===original.length&&original.every(n=>children.includes(n))});
       }
       observer.disconnect();return rows;
      });
      const rows=result.map(({order,...r})=>({...r,hash:createHash('sha256').update(JSON.stringify(order)).digest('hex')}));
      assert.ok(rows.every(r=>r.sameNodes));
      for(const i of [1,2,3,5]){assert.equal(rows[i].hash,rows[i-1].hash);assert.equal(rows[i].status,rows[i-1].status);if(version==='candidate'){assert.equal(rows[i].hidden,0);assert.equal(rows[i].child,0);}}
      assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
      output.push({base,version,route,rows});
     }finally{await context.close();}
    }
   }finally{await server.close();}
  }
 }
 for(const a of output.filter(r=>r.version==='baseline')){
  const b=output.find(r=>r.version==='candidate'&&r.base===a.base&&r.route===a.route);
  assert.deepEqual(a.rows.map(r=>[r.hash,r.status]),b.rows.map(r=>[r.hash,r.status]));
 }
}finally{await browser.close();}
console.log(JSON.stringify({browser:browser.version(),output},null,2));
