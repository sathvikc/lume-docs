// Frozen installed package comparison. No deployment.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,readdir,writeFile,unlink,symlink} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const [oldInstall,newInstall,root,sub,localeRoot,localeSub,own]=process.argv.slice(2).map(p=>path.resolve(p));
const versions=[oldInstall,newInstall];
const sha=b=>createHash('sha256').update(b).digest('hex');
const cli=p=>path.join(p,'node_modules/lume-docs/src/cli.js');
const configs=new Map();
for(const project of [root,sub])configs.set(project,await readFile(path.join(project,'lume.config.mjs'),'utf8'));
const execute=(installer,project,base,action)=>{
 const env={...process.env,LUME_DOCS_BASE:base};delete env.LUME_DOCS_SITE_URL;
 const start=performance.now();
 const result=spawnSync(process.execPath,[cli(installer),action],{cwd:project,env,encoding:'utf8',timeout:60000});
 assert.equal(result.status,0,result.stderr+result.stdout);
 return {ms:Math.round(performance.now()-start),warnings:result.stderr.trim(),status:result.stdout.trim()};
};
const stamp=async(dir,prefix='')=>{
 const out={};
 for(const entry of (await readdir(path.join(dir,prefix),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name,'en'))){
  const rel=prefix+entry.name;
  if(entry.isDirectory())Object.assign(out,await stamp(dir,rel+'/'));
  else{assert.ok(entry.isFile());out[rel]=sha(await readFile(path.join(dir,rel)));}
 }
 return out;
};
const results=[],times=[];
for(const [project,base,label] of [[root,'/','versioned'],[sub,'/lume-js/','versioned'],[localeRoot,'/','localized'],[localeSub,'/lume-js/','localized'],[own,'/','own frozen'],[own,'/lume-docs/','own frozen']]){
 for(const mode of label==='versioned'?['default','search']:['configured']){
  if(label==='versioned'){
   await writeFile(path.join(project,'lume.config.mjs'),configs.get(project));
   if(mode==='search'){
    const config=(await import(pathToFileURL(path.join(project,'lume.config.mjs')).href+'?search')).default;
    config.search=true;config.collections[0].search='body';config.collections[2].search='body-words';
    await writeFile(path.join(project,'lume.config.mjs'),'export default '+JSON.stringify(config,null,2)+';\n');
   }
  }
  const check=[],build=[],snapshots=[];
  for(const installer of versions){
   if(label==='own frozen'){
    const dest=path.join(project,'node_modules');try{await unlink(dest);}catch(e){if(e.code!=='ENOENT')throw e;}
    await symlink(path.join(installer,'node_modules'),dest);
   }
   check.push(execute(installer,project,base,'check'));
   build.push(execute(installer,project,base,'build'));
   snapshots.push(await stamp(path.join(project,'dist-docs')));
  }
  assert.equal(check[0].status,check[1].status);assert.equal(check[0].warnings,check[1].warnings);
  assert.equal(build[0].status,build[1].status);assert.equal(build[0].warnings,build[1].warnings);
  const different=[...new Set([...Object.keys(snapshots[0]),...Object.keys(snapshots[1])])].filter(f=>snapshots[0][f]!==snapshots[1][f]);
  assert.deepEqual(different,[],label+' '+base+' '+mode);
  results.push({label,base,mode,files:Object.keys(snapshots[1]).length,changed:different,outputHash:sha(JSON.stringify(snapshots[1])),check:check[1].status,warnings:check[1].warnings});
 }
}
// Warm up, then alternate first version in six paired full-process runs;
// the documented search corpus remains unchanged from the comparison above.
for(const project of [root,sub]){
 const base=project===root?'/':'/lume-js/';
 const elapsed=[[],[]];for(let i=0;i<6;i++){
  for(const j of i%2?[1,0]:[0,1])elapsed[j].push(execute(versions[j],project,base,'build').ms);
 }
 const median=xs=>{const s=[...xs].sort((a,b)=>a-b);return(s[2]+s[3])/2;};
 times.push({base,mode:'versioned with search',samplesMs:{baseline:elapsed[0],candidate:elapsed[1]},medianMs:{baseline:median(elapsed[0]),candidate:median(elapsed[1])}});
}
console.log(JSON.stringify({node:process.version,results,times},null,2));
