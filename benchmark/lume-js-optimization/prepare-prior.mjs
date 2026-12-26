// Add the 0.38.2 comparator without changing either of the existing fixtures.
import assert from 'node:assert/strict';
import {cp,mkdir,readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const [work,cli]=process.argv.slice(2).map(p=>path.resolve(p));
const cases=JSON.parse(await readFile(path.join(work,'cases.json'),'utf8'));
for(const c of cases.filter(c=>c.mode==='search'||c.entries)){
 const root=path.join(work,c.dir),source=path.join(root,'baseline'),project=path.join(root,'prior');
 await mkdir(project);
 const configuration=await import(pathToFileURL(path.join(source,'lume.config.mjs')));
 const cfg=configuration.default;
 for(const collection of cfg.collections)await cp(path.join(source,collection.source),path.join(project,collection.source),{recursive:true});
 await cp(path.join(source,'lume.config.mjs'),path.join(project,'lume.config.mjs'));
 for(const action of ['check','build']){
  const r=spawnSync(process.execPath,[cli,action],{cwd:project,env:{...process.env,LUME_DOCS_BASE:c.base},encoding:'utf8',timeout:300000});assert.equal(r.status,0,r.stdout+r.stderr);
 }
}
