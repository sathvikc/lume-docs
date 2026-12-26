import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
import {compress,textFile} from './server.mjs';
const work=path.resolve(process.argv[2]),cases=JSON.parse(await readFile(path.join(work,'cases.json'),'utf8'));
const sizes=async(root,prefix='')=>{
 const out={};
 for(const e of await readdir(path.join(root,prefix),{withFileTypes:true})){
  const rel=prefix+e.name;
  if(e.isDirectory())Object.assign(out,await sizes(root,rel+'/'));
  else if(e.isFile()){
   const data=await readFile(path.join(root,rel)),text=textFile(rel);
   out[rel]={raw:data.length,gzip:text?compress(data,'gzip').length:data.length,br:text?compress(data,'br').length:data.length,sha:createHash('sha256').update(data).digest('hex')};
  }
 }
 return out;
};
const total=files=>Object.values(files).reduce((sum,x)=>({raw:sum.raw+x.raw,gzip:sum.gzip+x.gzip,br:sum.br+x.br}),{raw:0,gzip:0,br:0});
const results=[];
for(const c of cases){
 const before=await sizes(path.join(work,c.dir,'baseline','dist-docs')),after=await sizes(path.join(work,c.dir,'candidate','dist-docs'));
 const changes=[...new Set([...Object.keys(before),...Object.keys(after)])].filter(f=>before[f]?.sha!==after[f]?.sha).sort();
 if(c.mode==='default')assert.deepEqual(changes,[]);
 if(c.mode==='search'||c.mode==='localized'||c.mode.includes('title')||c.mode.includes('guides'))assert.ok(changes.every(f=>/^(?:_lume\/search.*\.js|_lume\/lume.global.js|_lume\/lume-license.txt)$/.test(f)||f.endsWith('_search/index.html')),JSON.stringify(changes));
 if(c.mode==='copy'||c.mode==='clipboard')for(const file of changes){
  if(!file.endsWith('index.html')||file.endsWith('_search/index.html'))continue;
  const prior=await readFile(path.join(work,c.dir,'baseline','dist-docs',file),'utf8'),current=await readFile(path.join(work,c.dir,'candidate','dist-docs',file),'utf8');
  assert.ok(prior.includes('copy-code.js')&&current.includes('copy-code.js')&&current.includes('lume.global.js'),file);
 }
 const js=files=>Object.fromEntries(Object.entries(files).filter(([f])=>f.endsWith('.js')).sort(([a],[b])=>a.localeCompare(b)));
 results.push({case:c,baseline:{files:Object.keys(before).length,total:total(before),js:js(before)},candidate:{files:Object.keys(after).length,total:total(after),js:js(after)},changes});
}
console.log(JSON.stringify(results,null,2));
