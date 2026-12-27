import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gzipSync,brotliCompressSync} from 'node:zlib';
import path from 'node:path';
const [replay,oldPkg,newPkg,oldTar,newTar]=process.argv.slice(2).map(p=>path.resolve(p)),data=JSON.parse(await readFile(replay));
const archive=[];
for(const mount of ['root','sub'])for(const lang of ['ja','zh-cn','ar'])archive.push(...JSON.parse(await readFile(new URL('evidence/installed-'+mount+'-'+lang+'.json',import.meta.url))));
const key=r=>[r.base,r.variant,r.mode,r.lang,r.q].join('|'),prior=new Map(archive.map(r=>[key(r),r]));
for(const row of data.rows){
 // Archived candidate was original0.43.0 word mode; archived baseline
 // title/body scripts were byte-identical in 0.43.0. Both replay variants
 // must preserve those exact frozen result counts, ranks and full orders.
 const original=prior.get(key({...row,variant:row.mode==='words'?'candidate':'baseline'}));
 assert.ok(original,key(row));assert.deepEqual([row.count,row.rank,row.all],[original.count,original.rank,original.all],key(row));
}
assert.equal(data.rows.length,328);
const sha=b=>createHash('sha256').update(b).digest('hex'),size=b=>({raw:b.length,gzip:gzipSync(b).length,brotli:brotliCompressSync(b).length});
async function inventory(root,rel=''){let a=[];for(const e of(await readdir(path.join(root,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const n=rel+e.name;if(e.isDirectory())a.push(...await inventory(root,n+'/'));else{const b=await readFile(path.join(root,n));a.push({name:n,sha:sha(b),...size(b)});}}return a;}
const old=await inventory(oldPkg),next=await inventory(newPkg);
assert.deepEqual(old.map(f=>f.name),next.map(f=>f.name));
const changed=next.filter((f,i)=>f.sha!==old[i].sha);assert.deepEqual(changed.map(f=>f.name),['docs/reference/search.md','src/search-client.js']);
const tarballs=await Promise.all([oldTar,newTar].map(async f=>{const b=await readFile(f);return{sha:sha(b),bytes:b.length};}));
const priorByMount=new Map(data.inventories.filter(x=>x.variant==='baseline').map(x=>[x.base,x]));
const output=data.inventories.filter(x=>x.variant==='candidate').map(x=>{
 const before=priorByMount.get(x.base),diff=x.files.filter((f,i)=>f.sha!==before.files[i].sha);
 assert.deepEqual(diff.map(f=>f.name),['_lume/search-body-words-ar-localized.js']);
 return{base:x.base,files:x.files.length,changed:diff,previous:before.files.find(f=>f.name===diff[0].name),beforeBuildMs:before.buildMs,afterBuildMs:x.buildMs};
});
console.log(JSON.stringify({browser:data.browser,node:data.node,queryRows:data.rows.length,frozenRankOrderExact:true,rankOrderSha256:sha(JSON.stringify(data.rows.map(r=>[key(r),r.count,r.rank,r.all]))),packageFiles:next.length,packageChanged:changed,tarballs,output,
 browserChecks:data.browserChecks,transfer:data.transfer},null,2));
