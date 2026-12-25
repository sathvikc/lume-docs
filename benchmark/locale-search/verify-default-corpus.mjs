// Reproduce exact old/new default output on the already imported Lume.js v2.8 corpus.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,readdirSync,mkdtempSync,cpSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const [fixture,old,current]=process.argv.slice(2).map(x=>resolve(x));
assert.ok(fixture&&old&&current,'Pass imported release fixture and both installed CLIs');
const initial=(await import(pathToFileURL(join(fixture,'lume.config.mjs')))).default;
const root=mkdtempSync(join(tmpdir(),'lume-default-search-'));
const snapshot=(dir,prefix='')=>Object.fromEntries(readdirSync(dir,{withFileTypes:true}).flatMap(x=>x.isDirectory()?Object.entries(snapshot(join(dir,x.name),prefix+x.name+'/')):[[prefix+x.name,createHash('sha256').update(readFileSync(join(dir,x.name))).digest('hex')]]));
const results=[];
try{
 cpSync(join(fixture,'content'),join(root,'content'),{recursive:true});
 for(const base of ['/','/lume-js/'])for(const search of [false,true,'body']){
  writeFileSync(join(root,'lume.config.mjs'),'export default '+JSON.stringify({...initial,base,search}));
  const snapshots=[];
  for(const cli of [old,current]){
   for(const cmd of ['check','build'])execFileSync(process.execPath,[cli,cmd],{cwd:root,encoding:'utf8'});
   snapshots.push(snapshot(join(root,'dist-docs')));
  }
  assert.deepEqual(snapshots[1],snapshots[0]);
  const files=Object.entries(snapshots[0]).sort(([a],[b])=>a<b?-1:a>b?1:0);
  results.push({base,search,files:files.length,sha256:createHash('sha256').update(JSON.stringify(files)).digest('hex')});
 }
 console.log(JSON.stringify(results,null,2));
}finally{rmSync(root,{recursive:true,force:true});}
