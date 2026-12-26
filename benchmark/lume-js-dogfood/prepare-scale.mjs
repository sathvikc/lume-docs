import assert from 'node:assert/strict';
import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
const [source,oldCli,newCli,work]=process.argv.slice(2).map(p=>path.resolve(p));
try{await mkdir(work);}catch(e){if(e.code!=='EEXIST')throw e;}const configs=JSON.parse(await readFile(path.join(source,'search-configs.json'),'utf8')),cases=await readFile(path.join(work,'cases.json'),'utf8').then(JSON.parse,e=>{if(e.code==='ENOENT')return [];throw e;});
const labels=process.argv.slice(6);
for(const label of (labels.length?labels:['root-title','project-title','root-body-guides','project-body-words-guides'])){
 const cfg=configs[label],root=path.join(work,label);await mkdir(root);
 for(const [version,cli] of [['baseline',oldCli],['candidate',newCli]]){
  const project=path.join(root,version);await mkdir(project);
  for(const collection of cfg.collections)await cp(path.join(source,collection.source),path.join(project,collection.source),{recursive:true});
  await writeFile(path.join(project,'lume.config.mjs'),'export default '+JSON.stringify(cfg,null,2)+';\n');
  for(const action of ['check','build']){const r=spawnSync(process.execPath,[cli,action],{cwd:project,encoding:'utf8',timeout:180000});assert.equal(r.status,0,r.stderr+r.stdout);}
 }
 cases.push({base:cfg.base,mode:label,dir:label,entries:cfg.collections.map(c=>c.entry)});
 await writeFile(path.join(work,'cases.json'),JSON.stringify(cases,null,2)+'\n');
}
