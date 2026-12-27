// The actual installed CLI, outside the package under test. Never publish this fixture.
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,mkdir,cp,readFile,writeFile,readdir,rm,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:net';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
const [before,after,repo]=process.argv.slice(2).map(s=>path.resolve(s));
assert.ok(before&&after&&repo);
const temp=await mkdtemp(path.join(os.tmpdir(),'lume-cli-proof-'));
const run=(cli,cwd,args,base='/')=>{const r=spawnSync(process.execPath,[cli,...args],{cwd,env:{...process.env,LUME_DOCS_BASE:base},encoding:'utf8',timeout:20000});assert.equal(r.signal,null);return {status:r.status,stdout:r.stdout.trim(),stderr:r.stderr.trim()};};
const exists=async file=>{try{await lstat(file);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}};
async function tree(root,rel=''){
 const out=[];for(const entry of (await readdir(path.join(root,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const file=path.join(rel,entry.name);if(entry.isDirectory())out.push(...await tree(root,file));else out.push([file,createHash('sha256').update(await readFile(path.join(root,file))).digest('hex')]);}return out;
}
async function preview(cli,cwd,base,watch=false){
 const socket=createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');const port=socket.address().port;await new Promise(r=>socket.close(r));
 const url=`http://127.0.0.1:${port}`+base, child=spawn(process.execPath,[cli,'preview',String(port),...(watch?['--watch']:[])],{cwd,env:{...process.env,LUME_DOCS_BASE:base},stdio:['ignore','pipe','pipe']});let log='';child.stdout.on('data',d=>log+=d);child.stderr.on('data',d=>log+=d);
 const wait=async pred=>{const deadline=Date.now()+12000;while(Date.now()<deadline){if(pred(log))return;if(child.exitCode!==null)throw Error(log);await new Promise(r=>setTimeout(r,50));}throw Error('Preview timed out: '+log);};
 const stop=async()=>{if(child.exitCode===null&&child.signalCode===null){child.kill();await once(child,'exit');}};
 try{await wait(s=>s.includes('Preview: '+url));}catch(e){await stop();throw e;}
 return {url,wait,stop};
}
const results={versions:{before:run(before,temp,['--version']).stdout,after:run(after,temp,['--version']).stdout},init:{},mounts:{}};
try{
 for(const [name,cli] of [['before',before],['after',after]]){
  const dir=path.join(temp,name+'-init');await mkdir(dir);await writeFile(path.join(dir,'README.md'),'Existing package\n');
  const result=run(cli,dir,['init','docs-new']),files=(await tree(dir)).map(([f])=>f);
  results.init[name]={...result,files};
  assert.equal(result.status,name==='before'?0:1);
  assert.deepEqual(files,name==='before'?['docs/index.md','lume.config.mjs','README.md'].sort((a,b)=>a.toLowerCase().localeCompare(b.toLowerCase())):['README.md']);
 }
 for(const base of ['/','/manual/']){
  const mounts={};let oldBaseline;
  for(const [name,cli] of [['before',before],['after',after]]){
   const dir=path.join(temp,name+(base==='/'?'-root':'-sub'));await mkdir(dir);
   // Identical real 0.44.4 source content (from approved installed package), plus actual own-site assets/config.
   await cp(path.resolve(before,'../../content'),path.join(dir,'content'),{recursive:true});
   for(const f of ['site','vendor'])await cp(path.join(repo,f),path.join(dir,f),{recursive:true});
   const cfg=(await readFile(path.join(repo,'lume.config.mjs'),'utf8')).replace("from 'lume-docs'",'from '+JSON.stringify(pathToFileURL(path.resolve(cli,'../index.js')).href));
   await writeFile(path.join(dir,'lume.config.mjs'),"import {appendFileSync} from 'node:fs'; appendFileSync('config-canary.txt','loaded\\n');\n"+cfg);
   const configCanary=path.join(dir,'config-canary.txt'),out=path.join(dir,'dist-docs'),page=path.join(dir,'content/guide/install.md');
   assert.equal(run(cli,dir,['check'],base).status,0);assert.equal(run(cli,dir,['check','--all-links'],base).status,0);assert.equal(run(cli,dir,['build'],base).status,0);
   const baseline=await tree(out);if(oldBaseline)assert.deepEqual(baseline,oldBaseline);else oldBaseline=baseline;
   const server=await preview(cli,dir,base);try{for(const [rel,file] of [['','index.html'],['guide/install/','guide/install/index.html']]){const r=await fetch(server.url+rel);assert.equal(r.status,200);assert.deepEqual(Buffer.from(await r.arrayBuffer()),await readFile(path.join(out,file)));const h=await fetch(server.url+rel,{method:'HEAD'});assert.equal(h.status,200);assert.equal(await h.text(),'');}}finally{await server.stop();}
   await rm(configCanary);const original=await readFile(page,'utf8');await writeFile(page,original+'\n\n## New source marker\n');
   const badBuild=run(cli,dir,['build','--unknown'],base),buildLoaded=await exists(configCanary),unchanged=JSON.stringify(await tree(out))===JSON.stringify(baseline);
   if(buildLoaded)await rm(configCanary);const badCheck=run(cli,dir,['check','--unknown'],base),checkLoaded=await exists(configCanary);
   assert.equal(badBuild.status,name==='before'?0:1);assert.equal(badCheck.status,name==='before'?0:1);
   assert.equal(buildLoaded,name==='before');assert.equal(checkLoaded,name==='before');assert.equal(unchanged,name==='after');
   if(checkLoaded)await rm(configCanary);const invalidPort=run(cli,dir,['serve','65536'],base),portLoaded=await exists(configCanary);assert.equal(invalidPort.status,1);assert.equal(portLoaded,name==='before');
   await writeFile(page,original);assert.equal(run(cli,dir,['build'],base).status,0);assert.deepEqual(await tree(out),baseline);
   // A rejected build cannot alter the owned snapshot while a valid watch is running.
   let watch=null;if(name==='after'){
    const w=await preview(cli,dir,base,true);try{
     const last=await (await fetch(w.url+'guide/install/')).text();await rm(configCanary);
     const r=run(cli,dir,['build','--unknown'],base);assert.equal(r.status,1);assert.equal(await exists(configCanary),false);assert.equal(await (await fetch(w.url+'guide/install/')).text(),last);
     await writeFile(page,original+'\n\n[Broken](does-not-exist.md)\n');await w.wait(s=>s.includes('Preview rebuild failed'));assert.equal(await (await fetch(w.url+'guide/install/')).text(),last);assert.deepEqual(await tree(out),baseline);
     await writeFile(page,original);await w.wait(s=>(s.match(/Preview rebuilt/g)||[]).length===2);assert.deepEqual(await tree(out),baseline);watch='rejected CLI, broken link and recovery preserve previous files';
    }finally{await w.stop();}
   }
   mounts[name]={baselineFiles:baseline.length,validHttpPairs:2,badBuild,buildLoaded,unchanged,badCheck,checkLoaded,invalidPort,portLoaded,restored:true,watch};
  }
  results.mounts[base]=mounts;
 }
 console.log(JSON.stringify(results,null,2));
}finally{await rm(temp,{recursive:true,force:true});}
