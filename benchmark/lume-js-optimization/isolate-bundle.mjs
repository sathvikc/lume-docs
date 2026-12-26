// Diagnostic only: clone actual generated files and replace just the search
// app with the exact immediate-predecessor script. No installed package claim.
import assert from 'node:assert/strict';
import {cp,readFile,readdir,mkdir} from 'node:fs/promises';
import path from 'node:path';
const [source,output]=process.argv.slice(2).map(p=>path.resolve(p));
const cases=JSON.parse(await readFile(path.join(source,'cases.json'),'utf8')).filter(c=>c.mode==='search'||c.entries);
await mkdir(output);
for(const c of cases){
 const target=path.join(output,c.dir),root=path.join(source,c.dir);
 await mkdir(target);
 for(const [version,original] of [['baseline','baseline'],['candidate','candidate'],['prior','candidate']]){
  const dest=path.join(target,version,'dist-docs');
  await cp(path.join(root,original,'dist-docs'),dest,{recursive:true});
  if(version==='prior'){
   const assets=path.join(root,'baseline','dist-docs','_lume');
   for(const file of (await readdir(assets)).filter(f=>/^search.*\.js$/.test(f)))await cp(path.join(assets,file),path.join(dest,'_lume',file));
   assert.deepEqual(await readFile(path.join(dest,'_lume','lume.global.js')),await readFile(path.join(root,'candidate','dist-docs','_lume','lume.global.js')));
  }
 }
}
const {writeFile}=await import('node:fs/promises');
await writeFile(path.join(output,'cases.json'),JSON.stringify(cases,null,2)+'\n');
