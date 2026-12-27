import assert from 'node:assert/strict';
import {mkdir,cp,writeFile,readFile,unlink,readdir} from 'node:fs/promises';
import {createServer} from 'node:net';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import path from 'node:path';
const [pkg,light,dark,work]=process.argv.slice(2).map(p=>path.resolve(p)),rows=[],sleep=ms=>new Promise(r=>setTimeout(r,ms));
const sha=b=>createHash('sha256').update(b).digest('hex');
async function stamp(dir,rel=''){let rows=[];for(const e of(await readdir(path.join(dir,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const n=rel+e.name;if(e.isDirectory())rows.push(...await stamp(dir,n+'/'));else rows.push([n,sha(await readFile(path.join(dir,n)))]);}return rows;}
const wait=async f=>{const end=performance.now()+20000;while(!await f()){assert.ok(performance.now()<end,'watch timeout');await sleep(30);}};
for(const base of ['/','/project/']){
 const root=path.join(work,base==='/'?'root':'sub');await mkdir(path.join(root,'docs'),{recursive:true});await writeFile(path.join(root,'docs/index.md'),'# Introduction');await cp(light,path.join(root,'light.png'));await cp(dark,path.join(root,'dark.png'));
 await writeFile(path.join(root,'lume.config.mjs'),'export default '+JSON.stringify({base,theme:{logo:{light:'light.png',dark:'dark.png'}}}));
 const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const port=s.address().port;await new Promise(r=>s.close(r));
 const child=spawn(process.execPath,[path.join(pkg,'src/cli.js'),'preview',String(port),'--watch'],{cwd:root,stdio:['ignore','pipe','pipe']});let logs='';child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);const rebuilds=()=>logs.split('Preview rebuilt:').length-1;
 const url='http://127.0.0.1:'+port+base,out=path.join(root,'dist-docs');const checkImage=async(expected,file)=>{const res=await fetch(url);assert.equal(res.status,200);const page=await res.text();const m=page.match(/<picture><source[^>]*srcset="([^"]+)"[^>]*><img[^>]*src="([^"]+)"/);assert.ok(m);const source=file==='dark.png'?m[1]:m[2];assert.ok(source.includes(sha(expected)));const r=await fetch(new URL(source,url));assert.equal(r.status,200);assert.equal(sha(Buffer.from(await r.arrayBuffer())),sha(expected));};
 try{
  await wait(()=>logs.includes('Preview: '));const initial=await stamp(out),timings=[];
  for(const [file,original,alternate] of [['dark.png',dark,light],['light.png',light,dark]]){
   let prior=rebuilds(),start=performance.now();await cp(alternate,path.join(root,file));await wait(()=>rebuilds()>prior);await checkImage(await readFile(alternate),file);timings.push({file,ms:performance.now()-start});prior=rebuilds();await cp(original,path.join(root,file));await wait(()=>rebuilds()>prior);assert.deepEqual(await stamp(out),initial);
  }
  const oldLogs=logs.length;await unlink(path.join(root,'dark.png'));await wait(()=>logs.slice(oldLogs).includes('Preview rebuild failed'));assert.deepEqual(await stamp(out),initial);await checkImage(await readFile(dark),'dark.png');
  const prior=rebuilds();await cp(dark,path.join(root,'dark.png'));await wait(()=>rebuilds()>prior);assert.deepEqual(await stamp(out),initial);
  rows.push({base,timings,invalidRetained:true,restoredExact:true,files:initial.length});
 }finally{child.kill();await new Promise(r=>child.once('exit',r));}
}
console.log(JSON.stringify(rows,null,2));
