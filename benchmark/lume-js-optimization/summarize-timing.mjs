import {readFile} from 'node:fs/promises';
const files=process.argv.slice(2);
const sorted=values=>[...values].sort((a,b)=>a-b);
const median=values=>{const x=sorted(values),middle=Math.floor(x.length/2);return x.length%2?x[middle]:(x[middle-1]+x[middle])/2;};
const p95=values=>{const x=sorted(values);return x[Math.ceil(x.length*.95)-1];};
const aggregate=[];
for(const file of files){
 const {case:c,rows}=JSON.parse(await readFile(file,'utf8'));
 for(const route of new Set(rows.map(x=>x.route)))for(const version of ['prior','baseline','candidate']){
  const runs=rows.filter(x=>x.route===route&&x.version===version),queries=runs.flatMap(x=>x.queries),frames=queries.map(x=>x.twoFrameMs);
  aggregate.push({file,mode:c.mode,route,version,contexts:runs.length,samples:queries.length,
   frameMedian:median(frames),frameP95:p95(frames),
   handlerMedian:median(queries.map(x=>x.handlerMs)),layoutMedian:median(queries.map(x=>x.layoutMs)),
   dclMedian:median(runs.map(x=>x.initial.nav.domContentLoadedEventEnd)),
   heapMedian:median(runs.map(x=>x.cdp.heapAfter)),
   scriptSecondsMedian:median(runs.map(x=>x.cdp.scriptSeconds)),
   taskSecondsMedian:median(runs.map(x=>x.cdp.taskSeconds)),
   layoutSecondsMedian:median(runs.map(x=>x.cdp.layoutSeconds)),
   hiddenMutations:runs.reduce((s,x)=>s+x.queries.at(-1).mutations.hidden,0),
   childMutations:runs.reduce((s,x)=>s+x.queries.at(-1).mutations.child,0)});
 }
}
console.log(JSON.stringify(aggregate,null,2));
