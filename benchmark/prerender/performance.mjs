// Fresh processes, three rotated variants. Same 10 selected and 10 unselected
// distributed routes on the frozen 403-page corpus; no HTTP cache.
import assert from 'node:assert/strict';
import {fork} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {request,Agent} from 'node:http';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const [work,packageDir]=process.argv.slice(2).map(p=>path.resolve(p));
const cases=JSON.parse(await readFile(path.join(work,'cases.json'),'utf8')).filter(c=>c.mode==='historical');
const server=fileURLToPath(new URL('./server.mjs',import.meta.url));
const children=new Set(),results=[];
async function run(c,kind,hot,cold,rep){
 const start=performance.now(),project=path.join(work,c.name,kind==='ssg'?'ssg':'ssr');
 const child=fork(server,[kind,project,packageDir,c.base],{stdio:['ignore','ignore','pipe','ipc']});children.add(child);
 let err='';child.stderr.on('data',b=>err+=b);
 const ready=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error(err||'startup timeout')),120000);child.once('message',m=>{clearTimeout(timer);resolve(m);});child.once('exit',code=>{clearTimeout(timer);reject(Error(code+' '+err));});});
 ready.parentWallMs=performance.now()-start;assert.equal(ready.type,'ready');
 const agent=new Agent({keepAlive:true,maxSockets:1});
 const sample=route=>new Promise((resolve,reject)=>{
  const url=c.base+route.slice(1),begin=performance.now(),r=request({host:'127.0.0.1',port:ready.port,path:url,agent},res=>{
   const ttfb=performance.now()-begin,chunks=[];res.on('data',b=>chunks.push(b));res.on('end',()=>{const b=Buffer.concat(chunks);assert.equal(res.statusCode,200);assert.equal(b.length,Number(res.headers['content-length']));resolve({route,bytes:b.length,sha:createHash('sha256').update(b).digest('hex'),ttfb,complete:performance.now()-begin});});res.on('error',reject);
  });r.on('error',reject);r.end();
 });
 const metrics=()=>new Promise(resolve=>{child.once('message',resolve);child.send('metrics');});
 const phase=async(routes)=>{
  const before=await metrics(),samples=[];
  for(let i=0;i<10;i++)for(const route of routes)samples.push(await sample(route));
  const after=await metrics();
  return {before,after,cpuMs:(after.cpu.user+after.cpu.system-before.cpu.user-before.cpu.system)/1000,samples};
 };
 const warmup=await sample(hot[0]),hotResult=await phase(hot),coldResult=await phase(cold);
 agent.destroy();await new Promise(resolve=>{child.once('exit',()=>{children.delete(child);resolve();});child.send('stop');});
 return {kind,rep,ready,warmup,hot:hotResult,cold:coldResult};
}
try{
 for(const c of cases){
  const manifest=JSON.parse(await readFile(path.join(work,c.name,'ssg/dist-docs/manifest.json'),'utf8'));
  const hot=Array.from({length:10},(_,i)=>manifest[Math.floor(i*manifest.length/10)].route),cold=Array.from({length:10},(_,i)=>manifest[Math.floor((i+.5)*manifest.length/10)].route);
  const rows=[];
  for(let rep=0;rep<3;rep++){
   const order=['ssg','ssr','hybrid'];for(const kind of [...order.slice(rep),...order.slice(0,rep)])rows.push(await run(c,kind,hot,cold,rep));
  }
  const shape=r=>[r.warmup.sha,...r.hot.samples.map(s=>[s.route,s.bytes,s.sha]),...r.cold.samples.map(s=>[s.route,s.bytes,s.sha])];
  for(const row of rows){assert.deepEqual(shape(row),shape(rows[0]));if(row.kind==='hybrid')assert.deepEqual(row.ready.prerender,hot);}
  results.push({name:c.name,base:c.base,hot,cold,selectedBytes:rows[0].hot.samples.slice(0,10).reduce((s,x)=>s+x.bytes,0),rows});
  console.error(c.name,'complete');
 }
}finally{for(const child of children)child.kill();}
console.log(JSON.stringify({node:process.version,results},null,2));
