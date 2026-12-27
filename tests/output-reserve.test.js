import test from 'node:test';
import assert from 'node:assert/strict';
import { makeOutputReserve } from '../src/output-reserve.js';

// Exact previous registry, kept as an independent oracle, not shipped code.
const previous=()=>{const names=new Set();return f=>{const key=f.toLowerCase();if([...names].some(n=>n===key||n.startsWith(key+'/')||key.startsWith(n+'/')))throw new Error('Output collision: '+f);names.add(key);};};
function errors(factory,paths){const reserve=factory();return paths.map(name=>{try{reserve(name);return null;}catch(e){return e.message;}});}

test('indexed output reservation matches old predicate, first error and failed insert atomicity',()=>{
    const paths=['a','a.html','A','b','A.txt','B.txt','index.html','foo.','_lume','_lume/site.css','_lume/site.css/index.html','guide/index.html','guide','guide/Index.HTML','GUIDE/asset.png','guide/other/index.html','guide/other','guide2','guide2/index.html','.nojekyll','.lume-docs-output','404.html','manifest.json','redirects.json','sitemap.xml','foo//bar','/leading','','İ','i̇','K','k','é','É','é','é/x','é/x'];
    // The pure oracle intentionally includes names the generator rejects
    // earlier (Unicode, empty/odd separators); regular validation is unchanged.
    for(const a of paths)for(const b of paths)for(const c of paths){const seq=[a,b,c];assert.deepEqual(errors(makeOutputReserve,seq),errors(previous,seq));}
    let seed=123456789;const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed;};
    for(let i=0;i<1000;i++){const seq=Array.from({length:100},()=>paths[random()%paths.length]);assert.deepEqual(errors(makeOutputReserve,seq),errors(previous,seq));}
    // Prefix only at a slash boundary, never at an ordinary shared string prefix.
    assert.deepEqual(errors(makeOutputReserve,['foo','foobar','foo.txt','foo/bar','foobar/baz','foo.txt']),[null,null,null,'Output collision: foo/bar','Output collision: foobar/baz','Output collision: foo.txt']);
});
