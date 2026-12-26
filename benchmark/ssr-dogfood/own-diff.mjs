import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,readdir,symlink,unlink} from 'node:fs/promises';
import path from 'node:path';
const [oldProject,newProject,install]=process.argv.slice(2).map(p=>path.resolve(p));
const cli=path.join(install,'node_modules/lume-docs/src/cli.js');
const result=[];
const stamp=async(dir,prefix='')=>{
 const entries=await readdir(path.join(dir,prefix),{withFileTypes:true}),out={};
 for(const e of entries){const name=prefix+e.name;if(e.isDirectory())Object.assign(out,await stamp(dir,name+'/'));else{assert.ok(e.isFile());out[name]=createHash('sha256').update(await readFile(path.join(dir,name))).digest('hex');}}
 return out;
};
for(const base of ['/','/lume-docs/']){
 const snapshots=[];
 for(const p of [oldProject,newProject]){
  const link=path.join(p,'node_modules');
  try{await unlink(link);}catch(e){if(e.code!=='ENOENT')throw e;}
  await symlink(path.join(install,'node_modules'),link);
  for(const action of ['check','build']){
   const env={...process.env,LUME_DOCS_BASE:base};delete env.LUME_DOCS_SITE_URL;
   const r=spawnSync(process.execPath,[cli,action],{env,cwd:p,encoding:'utf8'});
   assert.equal(r.status,0,r.stderr+r.stdout);
  }
  snapshots.push(await stamp(path.join(p,'dist-docs')));
 }
 const changed=[...new Set([...Object.keys(snapshots[0]),...Object.keys(snapshots[1])])].filter(f=>snapshots[0][f]!==snapshots[1][f]).sort();
 result.push({base,files:Object.keys(snapshots[1]).length,changed});
}
console.log(JSON.stringify(result,null,2));
