// Compare the same frozen baseline own-site source with both installed CLIs.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,mkdir,cp,readFile,writeFile,readdir,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import os from 'node:os';
const [oldCli,newCli,repo]=process.argv.slice(2).map(p=>path.resolve(p));
const dir=await mkdtemp(path.join(os.tmpdir(),'lume-mime-own-'));
async function tree(root,rel=''){
 const all=[];for(const e of (await readdir(path.join(root,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const n=path.join(rel,e.name);if(e.isDirectory())all.push(...await tree(root,n));else all.push([n,createHash('sha256').update(await readFile(path.join(root,n))).digest('hex')]);}return all;
}
try{
 const results={};
 for(const base of ['/','/lume-docs/']){
  let frozen;
  for(const [label,cli] of [['old',oldCli],['new',newCli]]){
   const cwd=path.join(dir,label+(base==='/'?'-root':'-sub'));await mkdir(cwd);await cp(path.resolve(oldCli,'../../content'),path.join(cwd,'content'),{recursive:true});for(const f of ['site','vendor'])await cp(path.join(repo,f),path.join(cwd,f),{recursive:true});
   const cfg=(await readFile(path.join(repo,'lume.config.mjs'),'utf8')).replace("from 'lume-docs'",'from '+JSON.stringify(pathToFileURL(path.resolve(cli,'../index.js')).href));await writeFile(path.join(cwd,'lume.config.mjs'),cfg);
   for(const command of ['check','build']){const r=spawnSync(process.execPath,[cli,command],{cwd,env:{...process.env,LUME_DOCS_BASE:base},encoding:'utf8',timeout:30000});assert.equal(r.status,0,r.stderr);}
   const actual=await tree(path.join(cwd,'dist-docs'));if(frozen)assert.deepEqual(actual,frozen);else frozen=actual;
  }
  results[base]={identical:frozen.length,files:frozen};
 }
 console.log(JSON.stringify(results,null,2));
}finally{await rm(dir,{recursive:true,force:true});}
