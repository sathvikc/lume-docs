// Rebuild only the candidate using the identical prepared project inputs.
// The own-site source intentionally changes to include its release notes.
import assert from 'node:assert/strict';
import {readFile,cp,unlink,symlink} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
const [work,source,cli]=process.argv.slice(2).map(p=>path.resolve(p));
const cases=JSON.parse(await readFile(path.join(work,'cases.json'),'utf8'));
for(const c of cases){
 const project=path.join(work,c.dir,'candidate');
 if(c.mode==='own'){
  for(const f of ['content','site','lume.config.mjs'])await cp(path.join(source,f),path.join(project,f),{recursive:true});
  await unlink(path.join(project,'node_modules'));await symlink(path.resolve(cli,'../../..'),path.join(project,'node_modules'));
 }
 const env={...process.env,LUME_DOCS_BASE:c.base};delete env.LUME_DOCS_SITE_URL;
 for(const action of ['check','build']){
  const r=spawnSync(process.execPath,[cli,action],{cwd:project,env,encoding:'utf8',timeout:120000});
  assert.equal(r.status,0,r.stderr+r.stdout);
 }
 console.log(c.dir);
}
