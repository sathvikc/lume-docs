// Actual traced 459-path baseline sequence, separate isolated registry timing.
import {readFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {makeOutputReserve} from '../../src/output-reserve.js';
const previous=()=>{const names=new Set();return f=>{const key=f.toLowerCase();if([...names].some(n=>n===key||n.startsWith(key+'/')||key.startsWith(n+'/')))throw new Error('Output collision: '+f);names.add(key);};};
const actual=JSON.parse(await readFile(new URL('./real-paths.json',import.meta.url),'utf8'));
const synthetic=n=>['_lume/site.css','.lume-docs-output','.nojekyll','404.html','manifest.json','redirects.json','index.html',...Array.from({length:n},(_,i)=>`assets/group-${String(Math.floor(i/50)).padStart(4,'0')}/asset-${String(i).padStart(5,'0')}.txt`)];
const out={};
for(const [name,paths,loops] of [['real-paths',actual,20],['assets-1000',synthetic(1000),10],['assets-5000',synthetic(5000),2],['assets-10000',synthetic(10000),1]]){
    const samples=[];
    for(let pair=0;pair<7;pair++){
        for(const [variant,factory] of pair%2?[['new',makeOutputReserve],['old',previous]]:[['old',previous],['new',makeOutputReserve]]){
            let accepted=0;const start=performance.now();for(let run=0;run<loops;run++){const reserve=factory();for(const p of paths){reserve(p);accepted++;}}
            const ms=(performance.now()-start)/loops;assert.equal(accepted,paths.length*loops);samples.push({pair,variant,warmup:pair<2,msPerSequence:ms});
        }
    }
    out[name]={paths:paths.length,loops,samples};
}
console.log(JSON.stringify(out,null,2));
