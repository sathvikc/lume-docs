import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
const [work,oldCli,newCli]=process.argv.slice(2).map(p=>path.resolve(p));
const result=[];
const sample=async pid=>{try{const status=await readFile('/proc/'+pid+'/status','utf8');const stat=(await readFile('/proc/'+pid+'/stat','utf8')).split(') ').at(-1).split(' ');return {rssKiB:Number(status.match(/^VmRSS:\s+(\d+)/m)[1]),ticks:Number(stat[11])+Number(stat[12])};}catch{return null;}};
async function build(project,cli){
 const start=performance.now(),child=spawn(process.execPath,[cli,'build'],{cwd:project,stdio:['ignore','pipe','pipe']});
 let output='',error='',rss=0,ticks=0,samples=0;
 child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>error+=b);
 const timer=setInterval(async()=>{const v=await sample(child.pid);if(v){rss=Math.max(rss,v.rssKiB);ticks=Math.max(ticks,v.ticks);samples++;}},25);
 const code=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',resolve);});
 clearInterval(timer);assert.equal(code,0,error+output);
 return {ms:performance.now()-start,sampledPeakRssKiB:rss||null,sampledCpuTicks:ticks||null,samples,output:output.trim(),warnings:error.trim()};
}
for(const base of ['root','sub']){
 const data={baseline:[],candidate:[]};
 for(let rep=0;rep<6;rep++)for(const v of rep%2?['candidate','baseline']:['baseline','candidate'])data[v].push(await build(path.join(work,base+'-search',v),v==='baseline'?oldCli:newCli));
 result.push({base,mode:'versioned search',data});
}
console.log(JSON.stringify({node:process.version,platform:process.platform,arch:process.arch,result},null,2));
