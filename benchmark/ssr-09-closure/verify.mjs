// Same installed package twice; only copy the byte-identical approved
// upstream closure into the disposable second consumer. No source changes.
import assert from'node:assert/strict';import{readFile,readdir,writeFile}from'node:fs/promises';import{execFileSync}from'node:child_process';import{createHash}from'node:crypto';import{gzipSync,brotliCompressSync}from'node:zlib';import path from'node:path';
const[docs,archive,oldPkg,newPkg,docsTar]=process.argv.slice(2).map(p=>path.resolve(p));
const sha=b=>createHash('sha256').update(b).digest('hex'),sz=b=>({raw:b.length,gzip:gzipSync(b).length,brotli:brotliCompressSync(b).length,sha:sha(b)});
const pin=JSON.parse(await readFile(path.join(docs,'vendor/ssr/provenance.json'),'utf8')),tar=file=>execFileSync('tar',['-xOf',archive,'package/'+file],{maxBuffer:2*1024*1024}),meta=JSON.parse(tar('package.json'));
const archiveSha=sha(await readFile(archive));assert.equal(archiveSha,'5b8f448d486f070265cefb1e64838ab0490f2a4551e7be7ddaa4caea56fa0a80');assert.equal(meta.version,'0.9.1');assert.ok(!meta.dependencies||!Object.keys(meta.dependencies).length);
for(const[name,file]of Object.entries(pin.exports))assert.equal(meta.exports[name].default,'./'+file);
const closure=[];
for(const[file,expected]of Object.entries(pin.sha256)){
 const original=await readFile(path.join(docs,'vendor/ssr',file)),bytes=tar(file),a=path.join(oldPkg,'vendor/ssr',file),b=path.join(newPkg,'vendor/ssr',file);
 assert.equal(sha(original),expected);assert.deepEqual(bytes,original);assert.deepEqual(await readFile(a),bytes);assert.deepEqual(await readFile(b),bytes);await writeFile(b,bytes);closure.push({file,...sz(bytes),exact:true});
}
async function all(dir,rel=''){let out=[];for(const e of(await readdir(path.join(dir,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const f=rel+e.name;if(e.isDirectory())out.push(...await all(dir,f+'/'));else out.push({file:f,...sz(await readFile(path.join(dir,f)))});}return out;}
const a=await all(oldPkg),b=await all(newPkg);assert.deepEqual(a,b);
const sum=rows=>Object.fromEntries(['raw','gzip','brotli'].map(k=>[k,rows.reduce((n,r)=>n+r[k],0)]));
const omitted=execFileSync('tar',['-tf',archive],{encoding:'utf8'}).split('\n').filter(f=>f.startsWith('package/src/')&&!closure.some(r=>'package/'+r.file===f));
const tarBytes=await readFile(docsTar);assert.equal(sha(tarBytes),'4129600c4e3a963f447a5eaa1693441df6d20423955cc70c75ebc82caf347b8e');
console.log(JSON.stringify({upstreamVersion:meta.version,archiveSha,existingPin:pin.version,closure,omitted,installedFiles:a.length,allFiles:sum(a),javascript:sum(a.filter(r=>/\.m?js$/.test(r.file))),ssrClosure:sum(a.filter(r=>r.file.startsWith('vendor/ssr/src/'))),browserLume:a.find(r=>r.file==='vendor/lume-js/lume.global.js'),tarball:{bytes:tarBytes.length,sha:sha(tarBytes)},exact:true,installedHash:sha(JSON.stringify(a))},null,2));
