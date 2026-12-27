// Preserve individual real measurements without committing private local paths.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
const [experimental,final,output]=process.argv.slice(2).map(p=>path.resolve(p));
const old=JSON.parse(await readFile(experimental)),next=JSON.parse(await readFile(final));
await mkdir(output,{recursive:true});
const key=r=>[r.base,r.variant,r.mode,r.lang,r.q].join('|');
const by=new Map(next.rows.map(r=>[key(r),r]));
for(const r of old.rows){const n=by.get(key(r));assert.ok(n,key(r));assert.deepEqual([n.count,n.rank,n.all],[r.count,r.rank,r.all],key(r));}
assert.equal(old.rows.length,next.rows.length);
const median=a=>{const z=[...a].sort((a,b)=>a-b);return(z[(z.length-1)>>1]+z[z.length>>1])/2;};
const groups=[];
for(const lang of ['ja','zh-CN','ar'])for(const split of ['dev','holdout','negative']){
 const row={lang,split};
 for(const [variant,mode] of [['baseline','title'],['baseline','body'],['baseline','words'],['candidate','words']]){
  const r=next.rows.filter(x=>x.base==='/'&&x.lang===lang&&x.split===split&&x.variant===variant&&x.mode===mode);
  row[variant==='candidate'?'candidateWords':mode]={tasks:r.length,top1:r.filter(x=>x.rank===1).length,top5:r.filter(x=>x.rank&&x.rank<=5).length,nonempty:r.filter(x=>x.count>0).length,medianTwoFrameWallMs:median(r.map(x=>x.wallMs))};
 }
 groups.push(row);
}
let preserved=0;
for(const r of next.rows.filter(x=>x.variant==='baseline'&&x.mode==='words')){
 const candidate=by.get(key({...r,variant:'candidate'}));
 if(r.count||r.lang!=='ar'||r.split==='negative'){assert.deepEqual(candidate.all,r.all);preserved++;}
}
for(const r of next.rows.filter(x=>x.base==='/')){const other=by.get(key({...r,base:'/project/'}));assert.deepEqual([other.count,other.rank,other.all.map(([url,h])=>[url.slice('/project'.length),h])],[r.count,r.rank,r.all]);}
assert.ok(groups.find(x=>x.lang==='ar'&&x.split==='dev').candidateWords.top5-groups.find(x=>x.lang==='ar'&&x.split==='dev').words.top5>=2);
assert.ok(groups.find(x=>x.lang==='ar'&&x.split==='holdout').candidateWords.top5-groups.find(x=>x.lang==='ar'&&x.split==='holdout').words.top5>=2);
for(const [name,data] of [['experiment',old],['installed',next]]){
 for(const [i,base] of [['root','/'],['sub','/project/']])for(const lang of ['ja','zh-CN','ar']){
  const rows=data.rows.filter(x=>x.base===base&&x.lang===lang);
  await writeFile(path.join(output,name+'-'+i+'-'+lang.toLowerCase()+'.json'),JSON.stringify(rows,null,2)+'\n');
 }
 const meta={browser:data.browser,node:data.node,icu:data.icu,inventories:data.inventories.map(r=>({...r,built:{pages:r.built.pages,assets:r.built.assets}})),browserChecks:data.browserChecks,transfer:data.transfer};
 await writeFile(path.join(output,name+'-metadata.json'),JSON.stringify(meta,null,2)+'\n');
}
const summary={queryRows:next.rows.length,exactExperimentReplay:true,preserved,groups,browserChecks:next.browserChecks.length,transfers:next.transfer.length};
await writeFile(path.join(output,'summary.json'),JSON.stringify(summary,null,2)+'\n');console.log(JSON.stringify(summary,null,2));
