// Installed public API benchmark wrapper. The selection comes only from the
// independent static fixture's manifest, never from a request.
import assert from 'node:assert/strict';
import path from 'node:path';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const [kind,project,packageDir,base]=process.argv.slice(2);
if(kind==='ssg') await import('../rendering-modes/server.mjs');
else {
 assert.ok(kind==='ssr'||kind==='hybrid');
 const begin=performance.now(),cpuStart=process.cpuUsage();
 const cfg=(await import(pathToFileURL(path.join(project,'lume.config.mjs')))).default;
 const {serve}=await import(pathToFileURL(path.join(packageDir,'src/index.js')));
 const pages=JSON.parse(await readFile(path.join(project,'../ssg/dist-docs/manifest.json'),'utf8'));
 const selected=pages.length>20?Array.from({length:10},(_,i)=>pages[Math.floor(i*pages.length/10)].route):pages.filter((_,i)=>i%2===0).map(p=>p.route);
 const prerender=kind==='hybrid'?selected:[];
 const handle=await serve(cfg,project,{port:0,prerender});
 const metrics=()=>({rss:process.memoryUsage().rss,heap:process.memoryUsage().heapUsed,cpu:process.cpuUsage(cpuStart)});
 process.send({type:'ready',kind,base,port:Number(new URL(handle.url).port),startupMs:performance.now()-begin,...metrics(),reading:handle.pages,assets:handle.assets,prerender});
 process.on('message',async m=>{if(m==='metrics')process.send({type:'metrics',...metrics()});if(m==='stop'){await handle.close();process.exit(0);}});
}
