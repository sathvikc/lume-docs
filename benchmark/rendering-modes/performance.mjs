// Separate process per mode/trial, alternating order. Same frozen public
// reading routes, no HTTP cache, identity transfer, loopback only.
import assert from 'node:assert/strict';
import {fork,spawnSync} from 'node:child_process';
import {readFile,readdir,stat} from 'node:fs/promises';
import {request,Agent} from 'node:http';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const [work,packageDir]=process.argv.slice(2).map(p=>path.resolve(p));
const cases=JSON.parse(await readFile(path.join(work,'cases.json'),'utf8')).filter(x=>x.mode==='historical');
const production=process.env.LUME_DOCS_BENCH_PRODUCTION==='1';
const serverFile=fileURLToPath(new URL(production?'../node-serve/server.mjs':'./server.mjs',import.meta.url));
const children=new Set();
async function size(root){
 let files=0,bytes=0;
 for(const ent of await readdir(root,{withFileTypes:true})){
   const f=path.join(root,ent.name);
   if(ent.isDirectory()){const x=await size(f);files+=x.files;bytes+=x.bytes;}
   else if(ent.isFile()){files++;bytes+=(await stat(f)).size;}
 }
 return {files,bytes};
}
async function trial(c,kind,urls,rep){
 const started=performance.now(),project=path.join(work,c.name,kind);
 const child=fork(serverFile,[kind,project,packageDir,c.base],{stdio:['ignore','ignore','pipe','ipc']});children.add(child);
 let err='';child.stderr.on('data',b=>err+=b);
 const ready=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error(err||'startup timeout')),120000);child.once('message',m=>{clearTimeout(timer);resolve(m);});child.once('exit',code=>{clearTimeout(timer);reject(Error(String(code)+' '+err));});});
 assert.equal(ready.type,'ready');ready.parentWallMs=performance.now()-started;
 const agent=new Agent({keepAlive:true,maxSockets:1});
 const measure=url=>new Promise((resolve,reject)=>{
    const start=performance.now(),r=request({host:'127.0.0.1',port:ready.port,path:url,agent,headers:{'Accept-Encoding':'identity'}},res=>{
        const first=performance.now(),chunks=[];res.on('data',b=>chunks.push(b));res.on('end',()=>{const b=Buffer.concat(chunks);assert.equal(res.statusCode,200);assert.equal(b.length,Number(res.headers['content-length']));resolve({url,ttfbMs:first-start,completeMs:performance.now()-start,bytes:b.length,sha:createHash('sha256').update(b).digest('hex')});});res.on('error',reject);
    });r.on('error',reject);r.end();
 });
 const first=await measure(urls[0]),samples=[];
 for(let pass=0;pass<3;pass++)for(const url of urls)samples.push(await measure(url));
 const end=await new Promise(resolve=>{child.once('message',resolve);child.send('metrics');});
 agent.destroy();await new Promise(resolve=>{child.once('exit',()=>{children.delete(child);resolve();});child.send('stop');});
 return {kind,rep,ready,first,samples,end};
}
const results=[];
try{
 for(const c of cases){
  const original=path.join(work,c.name,'ssg'),pages=JSON.parse(await readFile(path.join(original,'dist-docs/manifest.json'),'utf8'));
  // Deterministically select 20 distributed reading routes from the actual
  // ordered manifest. No size-based cherry picking; same list every trial.
  const urls=Array.from({length:20},(_,i)=>c.base+pages[Math.floor(i*pages.length/20)].route.slice(1));
  const rows=[],builds=[];
  for(let rep=0;rep<3;rep++){
   const begin=performance.now(),r=spawnSync(process.execPath,[path.join(packageDir,'src/cli.js'),'build'],{cwd:original,encoding:'utf8',timeout:180000});assert.equal(r.status,0,r.stderr+r.stdout);builds.push({rep,ms:performance.now()-begin});
   for(const kind of rep%2?['ssr','ssg']:['ssg','ssr'])rows.push(await trial(c,kind,urls,rep));
  }
  for(let i=0;i<3;i++){
    const a=rows.find(r=>r.kind==='ssg'&&r.rep===i),b=rows.find(r=>r.kind==='ssr'&&r.rep===i);assert.deepEqual(a.samples.map(x=>[x.url,x.bytes,x.sha]),b.samples.map(x=>[x.url,x.bytes,x.sha]));assert.equal(a.first.sha,b.first.sha);
  }
  const source=await size(path.join(work,c.name,'ssr')),output=await size(path.join(original,'dist-docs'));
  results.push({case:c.name,base:c.base,urls,builds,source,output,rows});console.error(c.name,'timing complete');
 }
}finally{for(const c of children)c.kill();}
const runtime=await size(path.dirname(packageDir)),instrumentBytes=production?0:(await stat(path.join(packageDir,'src/research-snapshot.mjs'))).size;
console.log(JSON.stringify({node:process.version,...(production?{mode:'installed serve'}:{}),results,runtimeFiles:runtime.files,runtimeBytes:runtime.bytes,instrumentBytes},null,2));
