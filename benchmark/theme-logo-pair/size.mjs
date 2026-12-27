import {readFile,readdir} from 'node:fs/promises';
import{createHash}from'node:crypto';import{gzipSync,brotliCompressSync}from'node:zlib';import path from'node:path';import assert from'node:assert/strict';
const [oldPkg,newPkg,oldTar,newTar,work]=process.argv.slice(2).map(p=>path.resolve(p));
const sha=b=>createHash('sha256').update(b).digest('hex');
async function files(dir,rel=''){let a=[];for(const e of(await readdir(path.join(dir,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const name=rel+e.name;if(e.isDirectory())a.push(...await files(dir,name+'/'));else{const b=await readFile(path.join(dir,name));a.push({name,sha:sha(b),raw:b.length,gzip:gzipSync(b).length,brotli:brotliCompressSync(b).length});}}return a;}
const totals=fs=>({files:fs.length,...Object.fromEntries(['raw','gzip','brotli'].map(k=>[k,fs.reduce((n,f)=>n+f[k],0)]))});
const old=await files(oldPkg),next=await files(newPkg),js=f=>f.filter(f=>f.name.endsWith('.js')),browser=f=>f.filter(x=>x.name==='vendor/lume-js/lume.global.js');assert.deepEqual(browser(old),browser(next));
const changes=next.filter(f=>old.find(x=>x.name===f.name)?.sha!==f.sha).map(f=>f.name);
const tars=await Promise.all([oldTar,newTar].map(async f=>{const b=await readFile(f);return{bytes:b.length,sha:sha(b)};}));
const fixtures=[];for(const mount of ['root','sub'])for(const dir of ['ltr','rtl'])for(const variant of ['single','css','picture'])fixtures.push({mount,dir,variant,...totals(await files(path.join(work,mount,dir,variant,'dist-docs')))});
console.log(JSON.stringify({package:{old:totals(old),next:totals(next),oldJS:totals(js(old)),newJS:totals(js(next)),browser:browser(next),changes,tars},fixtures},null,2));
