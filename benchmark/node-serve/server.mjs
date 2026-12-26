// Benchmark-only wrapper. Static uses the unchanged earlier local file server;
// request-time invokes the public installed serve() API with no instrumentation.
import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const [kind,project,packageDir,base]=process.argv.slice(2);
if(kind==='ssg')await import('../rendering-modes/server.mjs');
else{
    assert.equal(kind,'ssr');
    const begin=performance.now(),cpuStart=process.cpuUsage();
    const cfg=(await import(pathToFileURL(path.join(project,'lume.config.mjs')))).default;
    const {serve}=await import(pathToFileURL(path.join(packageDir,'src/index.js')));
    const handle=await serve(cfg,project,{port:0});
    const metrics=()=>({rss:process.memoryUsage().rss,heap:process.memoryUsage().heapUsed,cpu:process.cpuUsage(cpuStart)});
    process.send({type:'ready',kind,base,port:Number(new URL(handle.url).port),startupMs:performance.now()-begin,...metrics(),reading:handle.pages,assets:handle.assets});
    process.on('message',async m=>{if(m==='metrics')process.send({type:'metrics',...metrics()});if(m==='stop'){await handle.close();process.exit(0);}});
}
