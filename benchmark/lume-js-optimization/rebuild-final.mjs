// Rebuild the final installed package using the same disposable fixtures.
import assert from 'node:assert/strict';
import {readFile,cp,unlink,symlink,readdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {createHash} from 'node:crypto';
const [work,source,cli,isolate]=process.argv.slice(2).map(p=>path.resolve(p));
const cases=JSON.parse(await readFile(path.join(work,'cases.json'),'utf8'));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function hashes(root,rel=''){
 const result=[];
 for(const e of (await readdir(path.join(root,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
  const name=path.join(rel,e.name);
  if(e.isDirectory())result.push(...await hashes(root,name));
  else if(e.isFile())result.push([name,hash(await readFile(path.join(root,name)))]);
 }
 return result;
}
const results=[];
for(const c of cases){
 const project=path.join(work,c.dir,'candidate');
 if(c.mode==='own'){
  for(const f of ['content','site','lume.config.mjs','vendor/lume-js'])await cp(path.join(source,f),path.join(project,f),{recursive:true});
  await unlink(path.join(project,'node_modules'));await symlink(path.resolve(cli,'../../..'),path.join(project,'node_modules'));
 }
 const env={...process.env,LUME_DOCS_BASE:c.base};delete env.LUME_DOCS_SITE_URL;
 // The scale corpus already ran complete check/build pairs in all three
 // earlier installed revisions. A final build runs the same validation.
 const actions=c.entries?['build']:['check','build'];
 for(const action of actions){
  const r=spawnSync(process.execPath,[cli,action],{cwd:project,env,encoding:'utf8',timeout:300000});assert.equal(r.status,0,r.stdout+r.stderr);
 }
 const output=await hashes(path.join(project,'dist-docs'));
 if(c.mode==='search'||c.entries)assert.deepEqual(output,await hashes(path.join(isolate,c.dir,'prior','dist-docs')));
 results.push({case:c,actions,files:output.length,diagnosticByteIdentical:c.mode==='search'||Boolean(c.entries),outputHash:hash(JSON.stringify(output))});
 console.error(c.dir);
}
console.log(JSON.stringify(results,null,2));
