// Derive repeatable byte/timing summaries from raw receipt. Full serve modes
// transmit identity: gzip/Brotli sizes are counterfactual from corresponding
// byte-identical generated files, not claimed network transfer.
import {readFile} from 'node:fs/promises';
import {gzipSync,brotliCompressSync} from 'node:zlib';
import path from 'node:path';
const [input,work]=process.argv.slice(2).map(p=>path.resolve(p));
const raw=JSON.parse(await readFile(input,'utf8')),out=[];
const med=a=>{const s=[...a].sort((a,b)=>a-b),i=Math.floor(s.length/2);return s.length%2?s[i]:(s[i-1]+s[i])/2;};
const keys=['requests','identity','gzip','brotli','bodyBytes'],empty=()=>Object.fromEntries(keys.map(k=>[k,0]));
for(const c of raw.result){
 const modes={},sizes=new Map();
 for(const mode of ['mini-static','csr','full-static','full-ssr','full-hybrid']){
  const rows=c.walks.filter(w=>w.mode===mode),journeys=[];if(!rows.length)continue;
  for(const row of rows){
   let total=empty(),cold=empty();
   if(row.rows[0].body){
    cold=row.rows[0].body;
    for(const r of row.rows)for(const k of keys)total[k]+=r.body[k];
   }else{
    for(const req of row.requests){
     if(req.cache||req.status!==200||req.encodedDataLength===0)continue;
     if(!sizes.has(req.route)){
      const rel=req.route.slice(c.base.length),file=path.join(work,c.case,'ssg/dist-docs',rel.endsWith('/')?rel+'index.html':rel);
      const b=await readFile(file);sizes.set(req.route,{identity:b.length,gzip:gzipSync(b).length,brotli:brotliCompressSync(b).length,bodyBytes:b.length,requests:1});
     }
     for(const k of keys)total[k]+=sizes.get(req.route)[k];
    }
    cold=null; // CDP events are not grouped at first settled route
   }
   journeys.push({total,cold,encodedWithHeaders:row.requests.reduce((n,r)=>n+(r.encodedDataLength??0),0),cachedResponses:row.requests.filter(r=>r.cache||r.encodedDataLength===0).length,initialMs:row.rows[0].elapsedMs,warmMs:row.rows.filter(r=>r.round===1).map(r=>r.elapsedMs),heapEndBytes:row.end.JSHeapUsedSize,taskEndSeconds:row.end.TaskDuration,scriptEndSeconds:row.end.ScriptDuration,journeyTaskProxySeconds:mode==='csr'?row.end.TaskDuration-row.initial.TaskDuration:row.rows.reduce((sum,r)=>sum+r.metrics.TaskDuration,0),journeyScriptProxySeconds:mode==='csr'?row.end.ScriptDuration-row.initial.ScriptDuration:row.rows.reduce((sum,r)=>sum+r.metrics.ScriptDuration,0),copyControls:row.rows.map(r=>r.copyControls)});
  }
  modes[mode]={journeyMedian:Object.fromEntries(keys.map(k=>[k,med(journeys.map(j=>j.total[k]))])),coldMedian:journeys[0].cold?Object.fromEntries(keys.map(k=>[k,med(journeys.map(j=>j.cold[k]))])):null,initialMedianMs:med(journeys.map(j=>j.initialMs)),warmMedianMs:med(journeys.flatMap(j=>j.warmMs)),heapEndMedianBytes:med(journeys.map(j=>j.heapEndBytes)),taskEndMedianSeconds:med(journeys.map(j=>j.taskEndSeconds)),scriptEndMedianSeconds:med(journeys.map(j=>j.scriptEndSeconds)),journeyTaskProxyMedianSeconds:med(journeys.map(j=>j.journeyTaskProxySeconds)),journeyScriptProxyMedianSeconds:med(journeys.map(j=>j.journeyScriptProxySeconds)),journeys};
 }
 out.push({case:c.case,modes});
}
console.log(JSON.stringify(out,null,2));
