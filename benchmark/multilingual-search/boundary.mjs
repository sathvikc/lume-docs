// Synthetic controls for a second accidental input bound or normalization.
import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const [oldPkg,newPkg,work,pw,chrome]=process.argv.slice(2).map(p=>path.resolve(p));
const {chromium}=await import(pathToFileURL(pw)),browser=await chromium.launch({executablePath:chrome,chromiumSandbox:true});
const sources={a:'a'.repeat(126)+'لا',b:'b'.repeat(126)+'لَا',c:'c'.repeat(125)+'لُا@',d:'d'.repeat(125)+'لا',e:'e'.repeat(126)+'لا@',f:'f'.repeat(126)+'لَا@',g:'ا가'};
const checks=[
 ['cap-marker-drop','a'.repeat(126)+'ﻻ@',['a'],[]],
 ['valid-expanded-128','b'.repeat(126)+'ﻻ',['b'],['b']],
 ['valid-fold-back-to-128','c'.repeat(125)+'ﻻَ@',['c'],['c']],
 ['marker-must-remain','c'.repeat(125)+'ﻻَ#',[],[]],
 ['missing-marker-at-128','d'.repeat(125)+'ﻻ@',[],[]],
 ['literal-129-preserved','e'.repeat(126)+'ﻻ@',['e'],['e']],
 ['over-bound-fold-abstention','f'.repeat(126)+'ﻻ@',['f'],[]],
 ['new-mixed-script-composition','اᄀَᅡ',['g'],[]],
 ['marks-only','َُِ',[],[]]
],rows=[];
try{
 for(const [mount,base] of [['root','/'],['sub','/project/']])for(const [variant,pkg] of [['previous',oldPkg],['corrected',newPkg]]){
  const {build,serve}=await import(pathToFileURL(path.join(pkg,'src/index.js'))),root=path.join(work,mount,variant);await mkdir(path.join(root,'docs'),{recursive:true});
  await writeFile(path.join(root,'docs/index.md'),'# Arabic boundary fixture\n');
  for(const [name,text] of Object.entries(sources))await writeFile(path.join(root,'docs',name+'.md'),'# Case '+name+'\n\n'+text+'\n');
  const cfg={base,lang:'ar',dir:'rtl',search:'body-words'};await build(cfg,root);
  const handle=await serve(cfg,root,{port:0,prerender:['/a/']});
  const ctx=await browser.newContext({viewport:{width:320,height:800}}),page=await ctx.newPage(),errors=[],outside=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{requests.push(r.url());if(!r.url().startsWith(new URL(handle.url).origin+'/'))outside.push(r.url());});
  try{
   const res=await page.goto(handle.url+'_search/');assert.equal(res.status(),200);assert.deepEqual(await res.body(),await readFile(path.join(root,'dist-docs/_search/index.html')));
   const input=page.locator('#search-query');assert.ok(await input.isVisible());const startRequests=requests.length;
   for(const [name,q,old,expected] of checks){
    await input.fill(q);assert.equal(await input.inputValue(),q);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const links=await page.locator('#search-results>li:not([hidden]) a').evaluateAll(ns=>ns.map(n=>n.getAttribute('href')));
    const routes=links.map(x=>x.slice(base.length).split('/')[0]);
    assert.deepEqual(routes,variant==='previous'?old:expected,name);
    rows.push({base,variant,name,rawUnits:q.length,normalizedUnits:q.normalize('NFKC').length,foldedUnits:q.normalize('NFKC').replace(/[\u064B-\u0652\u0670]/g,'').length,routes});
    await page.locator('#search-clear').click();
   }
   assert.equal(requests.length,startRequests);assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  }finally{await ctx.close();await handle.close();}
 }
}finally{await browser.close();}
console.log(JSON.stringify({browser:browser.version(),rows},null,2));
