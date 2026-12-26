import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {searchEntries,rankSearch} from '../src/search-client.js';
test('browser runtime and MIT license match the exact pinned Lume.js artifact',async()=>{
 const root=new URL('../vendor/lume-js/',import.meta.url);
 const meta=JSON.parse(await readFile(new URL('provenance.json',root),'utf8'));
 assert.deepEqual((await readdir(root)).sort(),['LICENSE','lume.global.js','provenance.json']);
 for(const [file,sha] of Object.entries(meta.sha256))assert.equal(createHash('sha256').update(await readFile(new URL(file,root))).digest('hex'),sha);
});
test('ranked rows preserve stable identities for Lume keyed updates',()=>{
 const entries=searchEntries([{text:'Repeat',label:'Repeat',blocks:['description']},{text:'Other',label:'Other',blocks:[]}],true);
 const a=rankSearch(entries,'repeat',true).ordered,b=rankSearch(entries,'REPEAT',true).ordered,c=rankSearch(entries,'',true).ordered;
 assert.equal(a[0],b[0]);assert.equal(a[1],b[1]);assert.equal(a[0],c[0]);assert.notEqual(a[1],c[1]);
});
