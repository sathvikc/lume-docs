import assert from 'node:assert/strict';import{cp,mkdir,readFile,readdir,writeFile,symlink}from'node:fs/promises';import{spawnSync}from'node:child_process';import{createHash}from'node:crypto';import path from'node:path';
const [source,oldPkg,newPkg,work]=process.argv.slice(2).map(p=>path.resolve(p));
async function stamp(dir,rel=''){let rows=[];for(const e of(await readdir(path.join(dir,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const n=rel+e.name;if(e.isDirectory())rows.push(...await stamp(dir,n+'/'));else rows.push([n,createHash('sha256').update(await readFile(path.join(dir,n))).digest('hex')]);}return rows;}
const rows=[];
for(const base of ['/','/lume-docs/']){
 const reports=[],snapshots=[];
 for(const [mode,pkg] of [['baseline',oldPkg],['candidate',newPkg]]){
  const dest=path.join(work,base==='/'?'root':'sub',mode);await mkdir(dest,{recursive:true});
  for(const f of ['content','site','vendor/lume-js'])await cp(path.join(source,f),path.join(dest,f),{recursive:true});
  await writeFile(path.join(dest,'lume.config.mjs'),await readFile(path.join(source,'lume.config.mjs')));
  await symlink(path.dirname(pkg),path.join(dest,'node_modules'));
  for(const action of ['check','build']){const r=spawnSync(process.execPath,[path.join(pkg,'src/cli.js'),action],{cwd:dest,env:{...process.env,LUME_DOCS_BASE:base,LUME_DOCS_SITE_URL:'https://docs.example.invalid'+base},encoding:'utf8',timeout:60000});assert.equal(r.status,0,r.stderr+r.stdout);reports.push({mode,action,report:r.stdout.trim()});}
  snapshots.push(await stamp(path.join(dest,'dist-docs')));
 }
 assert.deepEqual(snapshots[0],snapshots[1]);rows.push({base,files:snapshots[0].length,hash:createHash('sha256').update(JSON.stringify(snapshots[0])).digest('hex'),exact:true,reports});
}
console.log(JSON.stringify(rows,null,2));
