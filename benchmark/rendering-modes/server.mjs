// Loopback-only research HTTP adapter. No untrusted or request-derived file IO,
// authentication, production TLS, arbitrary headers or hot reload.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,readdir,lstat} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {gzipSync} from 'node:zlib';

const [kind,project,packageDir,base]=process.argv.slice(2);
assert.ok(['ssg','ssr'].includes(kind));
const begin=performance.now(),cpuStart=process.cpuUsage(),root=path.resolve(project),out=path.join(root,'dist-docs');
assert.ok(/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(base));
const files=new Map(),reading=new Map(),shared=new Map();
async function walk(dir,rel=''){
    for(const ent of await readdir(dir,{withFileTypes:true})){
        const name=rel+ent.name;
        if(ent.isDirectory())await walk(path.join(dir,ent.name),name+'/');
        else if(ent.isFile())files.set(name,path.join(dir,ent.name));
        else throw Error('Unexpected proof filesystem entry');
    }
}
let snapshot;
if(kind==='ssr'){
    const {researchSnapshot}=await import(pathToFileURL(path.join(packageDir,'src/research-snapshot.mjs')));
    const cfg=(await import(pathToFileURL(path.join(root,'lume.config.mjs')))).default;
    snapshot=await researchSnapshot(cfg,root);assert.equal(snapshot.base,base);
    for(const [key,render] of snapshot.reading)reading.set(key,render);
    for(const [key,body] of snapshot.shared)shared.set(key,body);
}else await walk(out);
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.xml':'application/xml; charset=utf-8','.txt':'text/plain; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.avif':'image/avif','.ico':'image/x-icon','.pdf':'application/pdf'};
const textType=ext=>['.html','.css','.js','.json','.xml','.txt'].includes(ext);
const has=f=>kind==='ssr'?reading.has(f)||shared.has(f):files.has(f);
const bodyFor=async f=>kind==='ssr'?(reading.has(f)?reading.get(f)():shared.get(f)):readFile(files.get(f));
const invalid=Buffer.from("<!doctype html><html lang=\"en\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'\"><title>Not found</title><h1>Not found</h1></html>");
let requests=0,rendered=0;
const server=createServer(async(req,res)=>{
    let status=404,body=invalid,ext='.html',valid=false;
    try{
        const raw=req.url.split('?')[0];
        // Match only this base and admitted literal/decoded ASCII components.
        // No URL-parser dot normalization, double decoding or dynamic disk path.
        if(!['GET','HEAD'].includes(req.method))throw Error('method');
        if(!['127.0.0.1:'+server.address().port,'localhost:'+server.address().port].includes(req.headers.host)||!raw.startsWith(base)||/%2f|%5c/i.test(raw))throw Error('request');
        const rel=decodeURIComponent(raw.slice(base.length));
        if(rel.split('/').some((s,i,a)=>s?(!/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(s)||s.endsWith('.')):i!==a.length-1))throw Error('path');
        valid=true;
        let file=rel.endsWith('/')||rel===''?rel+'index.html':rel;
        if(!has(file)&&has(rel+'/index.html'))file=rel+'/index.html';
        if(has(file)){
            status=file==='404.html'?404:200;ext=path.extname(file);
            if(kind==='ssr'&&reading.has(file))rendered++;
            body=await bodyFor(file);
        }else body=await bodyFor('404.html');
    }catch{
        if(valid){status=500;body=Buffer.from("<!doctype html><title>Unavailable</title><h1>Unavailable</h1>");}
    }
    requests++;
    const compress=textType(ext)&&String(req.headers['accept-encoding']??'').split(',').map(s=>s.trim()).includes('gzip');
    const bytes=compress?gzipSync(body,{level:6}):body;
    // Deliberately no cache for this fair local request-time workload. Never
    // derive canonical URL or content from Host, Cookie, or Authorization.
    res.writeHead(status,{'Content-Type':mime[ext]??'application/octet-stream','Cache-Control':kind==='ssr'?'private, no-store':'no-store','X-Content-Type-Options':'nosniff','Content-Length':bytes.length,...(textType(ext)?{'Vary':'Accept-Encoding'}:{}),...(compress?{'Content-Encoding':'gzip'}:{})});
    res.end(req.method==='HEAD'?undefined:bytes);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const metrics=()=>({rss:process.memoryUsage().rss,heap:process.memoryUsage().heapUsed,cpu:process.cpuUsage(cpuStart),requests,rendered});
process.send({type:'ready',kind,base,port:server.address().port,startupMs:performance.now()-begin,...metrics(),reading:reading.size,shared:shared.size,sharedBytes:[...shared.values()].reduce((s,b)=>s+b.length,0),files:kind==='ssg'?files.size:reading.size+shared.size});
process.on('message',m=>{if(m==='metrics')process.send({type:'metrics',...metrics()});if(m==='stop'){server.closeAllConnections();server.close(()=>process.exit(0));}});
