// Compare all outputs of identical frozen inputs against two installed pins,
// then measure three paired full-process builds per historical mount.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile,readdir,unlink,symlink} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
const [work,oldPackage,newPackage]=process.argv.slice(2).map(p=>path.resolve(p));
const cases=JSON.parse(await readFile(path.join(work,'cases.json'),'utf8'));
const sha=b=>createHash('sha256').update(b).digest('hex');
async function stamp(dir,rel=''){
 const rows=[];
 for(const e of (await readdir(path.join(dir,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
  const name=rel+e.name;
  if(e.isDirectory())rows.push(...await stamp(dir,name+'/'));else{const b=await readFile(path.join(dir,name));rows.push([name,b.length,sha(b)]);}
 }
 return rows;
}
const sample=async pid=>{try{const status=await readFile('/proc/'+pid+'/status','utf8'),stat=(await readFile('/proc/'+pid+'/stat','utf8')).split(') ').at(-1).split(' ');return {rssKiB:Number(status.match(/^VmRSS:\s+(\d+)/m)[1]),ticks:Number(stat[11])+Number(stat[12])};}catch{return null;}};
async function execute(project,pkg,action){
 const start=performance.now(),child=spawn(process.execPath,[path.join(pkg,'src/cli.js'),action],{cwd:project,stdio:['ignore','pipe','pipe']});
 let output='',error='',rss=0,ticks=0,samples=0;
 child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>error+=b);
 const timer=setInterval(async()=>{const v=await sample(child.pid);if(v){rss=Math.max(rss,v.rssKiB);ticks=Math.max(ticks,v.ticks);samples++;}},25);
 const code=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',resolve);});
 clearInterval(timer);assert.equal(code,0,error+output);
 return {ms:performance.now()-start,sampledPeakRssKiB:rss||null,sampledCpuTicks:ticks||null,samples,output:output.trim(),warnings:error.trim()};
}
const pairs=[];
for(const c of cases){
 const p=path.join(work,c.name,'ssg'),out=path.join(p,'dist-docs'),rows=[];
 for(const [label,pkg] of [['baseline',oldPackage],['candidate',newPackage]]){
  if(c.mode==='own'){await unlink(path.join(p,'node_modules'));await symlink(path.dirname(pkg),path.join(p,'node_modules'));}
  const check=await execute(p,pkg,'check'),build=await execute(p,pkg,'build'),files=await stamp(out);
  rows.push({label,check,build,files});
 }
 assert.deepEqual(rows[0].files,rows[1].files,c.name);
 const {files}=rows[1];const data={case:c.name,files:files.length,bytes:files.reduce((n,f)=>n+f[1],0),outputHash:sha(JSON.stringify(files)),exact:true,check:rows.map(r=>r.check),build:rows.map(r=>r.build)};
 if(c.mode==='historical'){
  data.timing=[];
  for(let i=0;i<3;i++)for(const [label,pkg] of i%2?[['candidate',newPackage],['baseline',oldPackage]]:[['baseline',oldPackage],['candidate',newPackage]]){
   const run=await execute(p,pkg,'build');assert.deepEqual(await stamp(out),files);data.timing.push({label,rep:i,...run});
  }
 }
 pairs.push(data);console.error(c.name,'exact',files.length);
}
console.log(JSON.stringify({node:process.version,pairs},null,2));
