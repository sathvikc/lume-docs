// Two exact installed packages; original unmodified imported config at both bases.
import {spawnSync} from 'node:child_process';
import {readdir,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import path from 'node:path';
const [old,next,root,sub]=process.argv.slice(2).map(p=>path.resolve(p)),rows=[];
async function hash(root,rel=''){
 const files=[];
 for(const ent of (await readdir(path.join(root,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
  const f=rel+ent.name;
  if(ent.isDirectory())files.push(...await hash(root,f+'/'));
  else files.push([f,createHash('sha256').update(await readFile(path.join(root,f))).digest('hex')]);
 }
 return files;
}
for(const [project,base] of [[root,'/'],[sub,'/lume-js/']]){
 const run=cli=>{const r=spawnSync(process.execPath,[cli,'build'],{cwd:project,encoding:'utf8',timeout:180000});assert.equal(r.status,0,r.stdout+r.stderr);return r.stdout.trim();};
 const oldReport=run(old),a=await hash(path.join(project,'dist-docs')),newReport=run(next),b=await hash(path.join(project,'dist-docs'));assert.deepEqual(a,b);
 rows.push({base,files:a.length,hash:createHash('sha256').update(JSON.stringify(a)).digest('hex'),oldReport,newReport,exact:true});
}
console.log(JSON.stringify(rows,null,2));
