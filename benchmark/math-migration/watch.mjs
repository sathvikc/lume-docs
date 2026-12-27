// Actual installed watch command in disposable fixture, edit/repair/last-good.
import assert from 'node:assert/strict';
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createServer} from 'node:net';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import path from 'node:path';
const [work,oldPkg,newPkg]=process.argv.slice(2).map(p=>path.resolve(p));
async function stamp(dir,rel=''){
 let rows=[];for(const e of (await readdir(path.join(dir,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const n=rel+e.name; if(e.isDirectory())rows.push(...await stamp(dir,n+'/'));else rows.push([n,createHash('sha256').update(await readFile(path.join(dir,n))).digest('hex')]);}
 return rows;
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const wait=async f=>{const end=performance.now()+20000;while(!await f()){assert.ok(performance.now()<end,'watch timeout');await sleep(20);}};
const result=[];
for(const mount of ['root','sub'])for(const mode of ['baseline','candidate']){
 const project=path.join(work,mount,mode),pkg=mode==='baseline'?oldPkg:newPkg,base=mount==='root'?'/':'/project/',out=path.join(project,'dist-docs'),file=path.join(project,'docs/controls.md'),original=await readFile(file),s=createServer();
 await new Promise(r=>s.listen(0,'127.0.0.1',r));const port=s.address().port;await new Promise(r=>s.close(r));
 const child=spawn(process.execPath,[path.join(pkg,'src/cli.js'),'preview',String(port),'--watch'],{cwd:project,stdio:['ignore','pipe','pipe']});let stdout='',stderr='';
 child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
 const rebuilds=()=>stdout.split('Preview rebuilt:').length-1;
 try{
  await wait(()=>stdout.includes('Preview: '));
  const initial=await stamp(out),start=performance.now(),previous=rebuilds();
  await writeFile(file,Buffer.concat([original,Buffer.from('\n\nUnique watch notation: $x^2+1$.\n')]));
  await wait(()=>rebuilds()>previous);const elapsed=performance.now()-start;
  const response=await fetch('http://127.0.0.1:'+port+base+'controls/'),body=await response.text();assert.equal(response.status,200);assert.match(body,/Unique watch notation:/);
  if(mode==='candidate')assert.match(body,/<annotation encoding="application\/x-tex">x\^2\+1<\/annotation>/);
  const verified=performance.now()-start;const edited=await stamp(out);assert.notDeepEqual(edited,initial);
  let invalidRetained=null;
  if(mode==='candidate'){
   await writeFile(file,Buffer.concat([original,Buffer.from('\n\n$\\href{https://example.invalid}{x}$\n')]));
   await wait(()=>stderr.includes('Preview rebuild failed:'));
   assert.deepEqual(await stamp(out),edited);invalidRetained=true;
  }
  const beforeRestore=rebuilds();await writeFile(file,original);await wait(()=>rebuilds()>beforeRestore);assert.deepEqual(await stamp(out),initial);
  result.push({base,mode,files:initial.length,writeToRebuildMs:elapsed,writeToVerifiedHttpMs:verified,invalidRetained,restoredExact:true});
 }finally{await writeFile(file,original);child.kill();await new Promise(r=>child.once('exit',r));}
}
console.log(JSON.stringify(result,null,2));
