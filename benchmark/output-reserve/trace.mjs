// Trace only a disposable copy of the old installed package, never timed.
import {cp,mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
const [oldCli,site]=process.argv.slice(2).map(p=>path.resolve(p));
const pkg=path.resolve(oldCli,'../..'),tmp=await mkdtemp(path.join(path.dirname(pkg),'.reserve-trace-'));
try{
    await cp(pkg,tmp,{recursive:true});const file=path.join(tmp,'src/index.js'),source=await readFile(file,'utf8');
    const before='const reserve=f=>{const key=f.toLowerCase();';assert.ok(source.includes(before));
    await writeFile(file,source.replace(before,"const reserve=f=>{console.log('RESERVE '+JSON.stringify(f));const key=f.toLowerCase();"));
    const r=spawnSync(process.execPath,[path.join(tmp,'src/cli.js'),'check'],{cwd:site,encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024});assert.equal(r.status,0,r.stderr);
    const paths=r.stdout.split('\n').filter(line=>line.startsWith('RESERVE ')).map(line=>JSON.parse(line.slice(8)));assert.equal(paths.length,459);
    console.log(JSON.stringify(paths,null,2));
}finally{await rm(tmp,{recursive:true,force:true});}
