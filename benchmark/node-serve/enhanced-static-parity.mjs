// Exact old/new enhanced static fixture files; own prose changed intentionally.
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
const [before,after]=process.argv.slice(2).map(p=>path.resolve(p));
async function hashes(dir,rel=''){
 const result=[];
 for(const e of (await readdir(path.join(dir,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
  const f=rel+e.name;
  if(e.isDirectory())result.push(...await hashes(dir,f+'/'));
  else result.push([f,createHash('sha256').update(await readFile(path.join(dir,f))).digest('hex')]);
 }
 return result;
}
const cases=JSON.parse(await readFile(path.join(after,'cases.json'),'utf8')).filter(c=>c.mode!=='own'),results=[];
for(const c of cases){
 const a=await hashes(path.join(before,c.name,'ssg/dist-docs')),b=await hashes(path.join(after,c.name,'ssg/dist-docs'));
 assert.deepEqual(a,b,c.name);results.push({case:c.name,files:a.length,hash:createHash('sha256').update(JSON.stringify(a)).digest('hex'),exact:true});
}
console.log(JSON.stringify(results,null,2));
