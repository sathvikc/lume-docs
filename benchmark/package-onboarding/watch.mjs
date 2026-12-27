// Actual installed preview --watch on the adapted public package, both mounts.
import assert from 'node:assert/strict';import{readFile,writeFile,readdir}from'node:fs/promises';import{createServer}from'node:net';import{spawn}from'node:child_process';import{createHash}from'node:crypto';import path from'node:path';
const [work,pkg]=process.argv.slice(2).map(p=>path.resolve(p)),rows=[],sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function stamp(dir,rel=''){let a=[];for(const e of(await readdir(path.join(dir,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const n=rel+e.name;if(e.isDirectory())a.push(...await stamp(dir,n+'/'));else a.push([n,createHash('sha256').update(await readFile(path.join(dir,n))).digest('hex')]);}return a;}
const wait=async f=>{const end=performance.now()+20000;while(!await f()){assert.ok(performance.now()<end,'watch timeout');await sleep(20);}};
for(const mount of ['root','sub']){
 const dir=path.join(work,mount,'linked/new'),base=mount==='root'?'/':'/copilot-cost-analyzer/',file=path.join(dir,'docs/README.md'),original=await readFile(file),out=path.join(dir,'dist-docs');
 const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const port=s.address().port;await new Promise(r=>s.close(r));
 const child=spawn(process.execPath,[path.join(pkg,'src/cli.js'),'preview',String(port),'--watch'],{cwd:dir,stdio:['ignore','pipe','pipe']});let stdout='',stderr='';child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);const rebuilds=()=>stdout.split('Preview rebuilt:').length-1;
 const get=async suffix=>{const r=await fetch('http://127.0.0.1:'+port+base+suffix);assert.equal(r.status,200);return await r.text();};
 try{await wait(()=>stdout.includes('Preview: '));const initial=await stamp(out),start=performance.now(),prior=rebuilds();await writeFile(file,Buffer.concat([original,Buffer.from('\n\n## Watched adoption marker\n')]));await wait(()=>rebuilds()>prior);const rebuilt=performance.now()-start;assert.match(await get(''),/Watched adoption marker/);assert.match(await get('_search/'),/Watched adoption marker/);const lastGood=await stamp(out);assert.notDeepEqual(lastGood,initial);
 const n=rebuilds();await writeFile(file,Buffer.concat([original,Buffer.from('\n\n[invalid](missing.md)\n')]));await wait(()=>stderr.includes('missing.md'));assert.equal(rebuilds(),n);assert.deepEqual(await stamp(out),lastGood);assert.match(await get(''),/Watched adoption marker/);
 const restore=rebuilds();await writeFile(file,original);await wait(()=>rebuilds()>restore);assert.deepEqual(await stamp(out),initial);assert.doesNotMatch(await get(''),/Watched adoption marker/);rows.push({base,files:initial.length,writeToRebuildMs:rebuilt,searchUpdated:true,invalidRetained:true,restoredExact:true});
 }finally{await writeFile(file,original);child.kill();await new Promise(r=>child.once('exit',r));}
}
console.log(JSON.stringify(rows,null,2));
