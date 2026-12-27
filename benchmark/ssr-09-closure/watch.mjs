// One real owned-site edit per installed A/A case; no timing claim.
import assert from'node:assert/strict';import{readFile,writeFile,readdir}from'node:fs/promises';import{createServer}from'node:net';import{spawn}from'node:child_process';import{createHash}from'node:crypto';import path from'node:path';
const [work,oldPkg,newPkg]=process.argv.slice(2).map(p=>path.resolve(p)),rows=[],sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function stamp(dir,rel=''){let rows=[];for(const e of(await readdir(path.join(dir,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const n=rel+e.name;if(e.isDirectory())rows.push(...await stamp(dir,n+'/'));else rows.push([n,createHash('sha256').update(await readFile(path.join(dir,n))).digest('hex')]);}return rows;}
const wait=async f=>{const end=performance.now()+20000;while(!await f()){assert.ok(performance.now()<end,'watch timeout');await sleep(20);}};
for(const mount of ['root','sub'])for(const mode of ['baseline','closure']){
 const dir=path.join(work,mount,mode),pkg=mode==='baseline'?oldPkg:newPkg,base=mount==='root'?'/':'/lume-docs/',file=path.join(dir,'content/guide/install.md'),original=await readFile(file),out=path.join(dir,'dist-docs');
 const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const port=s.address().port;await new Promise(r=>s.close(r));
 const child=spawn(process.execPath,[path.join(pkg,'src/cli.js'),'preview',String(port),'--watch'],{cwd:dir,stdio:['ignore','pipe','pipe']});let stdout='';child.stdout.on('data',b=>stdout+=b);const rebuilds=()=>stdout.split('Preview rebuilt:').length-1;
 try{await wait(()=>stdout.includes('Preview: '));const initial=await stamp(out),start=performance.now(),prior=rebuilds();await writeFile(file,Buffer.concat([original,Buffer.from('\n\nClosure A/A watch marker.\n')]));await wait(()=>rebuilds()>prior);const rebuilt=performance.now()-start;const r=await fetch('http://127.0.0.1:'+port+base+'guide/install/');assert.equal(r.status,200);assert.match(await r.text(),/Closure A\/A watch marker/);const verified=performance.now()-start,edited=await stamp(out);assert.notDeepEqual(initial,edited);
 const beforeRestore=rebuilds();await writeFile(file,original);await wait(()=>rebuilds()>beforeRestore);assert.deepEqual(await stamp(out),initial);
 rows.push({base,mode,files:initial.length,writeToRebuildMs:rebuilt,writeToHttpMs:verified,editedHash:createHash('sha256').update(JSON.stringify(edited)).digest('hex'),restoredExact:true});
 }finally{await writeFile(file,original);child.kill();await new Promise(r=>child.once('exit',r));}
}
for(let i=0;i<rows.length;i+=2)assert.equal(rows[i].editedHash,rows[i+1].editedHash);
console.log(JSON.stringify(rows,null,2));
