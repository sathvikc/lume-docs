import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {readFile,readdir} from 'node:fs/promises';
import {searchEntries,rankSearch} from '../src/search-client.js';
test('browser runtime subset and MIT license match the exact recorded build',async()=>{
 const root=new URL('../vendor/lume-js/',import.meta.url);
 const meta=JSON.parse(await readFile(new URL('provenance.json',root),'utf8'));
 assert.deepEqual((await readdir(root)).sort(),['LICENSE','lume.global.js','provenance.json']);
 for(const [file,sha] of Object.entries(meta.sha256))assert.equal(createHash('sha256').update(await readFile(new URL(file,root))).digest('hex'),sha);
 const ctx=vm.createContext({console,queueMicrotask});
 vm.runInContext(await readFile(new URL('lume.global.js',root),'utf8'),ctx);
 assert.deepEqual(Object.keys(ctx.Lume).sort(),[...meta.build.exports].sort());
});
test('ranked rows preserve stable identities for Lume keyed updates',()=>{
 const entries=searchEntries([{text:'Repeat',label:'Repeat',blocks:['description']},{text:'Other',label:'Other',blocks:[]}],true);
 const a=rankSearch(entries,'repeat',true).ordered,b=rankSearch(entries,'REPEAT',true).ordered,c=rankSearch(entries,'',true).ordered;
 assert.equal(a[0],b[0]);assert.equal(a[1],b[1]);assert.equal(a[0],c[0]);assert.notEqual(a[1],c[1]);
});

test('explicit watched query does not track a synchronous subscriber read during a batch',async()=>{
 const warnings=[],ctx=vm.createContext({console:{warn:(...a)=>warnings.push(a.join(' ')),error:(...a)=>warnings.push(a.join(' '))},queueMicrotask});
 vm.runInContext(await readFile(new URL('../vendor/lume-js/lume.global.js',import.meta.url),'utf8'),ctx);
 vm.runInContext(`const store=Lume.state({query:'',items:[]});let calls=0,reads=0;
 store.$subscribe('items',()=>{void store.items;reads++});
 Lume.watch(store,'query',query=>{calls++;Lume.batch(()=>{store.items=[query]})});
 store.query='value';queueMicrotask(()=>{globalThis.observed=JSON.stringify({calls,reads,items:store.items});})`,ctx);
 await new Promise(resolve=>queueMicrotask(resolve));
 assert.deepEqual(JSON.parse(ctx.observed),{calls:2,reads:3,items:['value']});
 assert.deepEqual(warnings,[]);
});
