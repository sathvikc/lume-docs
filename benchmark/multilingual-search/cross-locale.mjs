import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const [work,pw,chrome]=process.argv.slice(2).map(p=>path.resolve(p)),{chromium}=await import(pathToFileURL(pw)),browser=await chromium.launch({executablePath:chrome,chromiumSandbox:true}),rows=[];
try{
 for(const [mount,base] of [['root','/'],['sub','/project/']])for(const variant of ['baseline','candidate']){
  const root=path.join(work,mount,variant,'dist-docs'),map=new Map();async function walk(d,pre=''){for(const e of await readdir(d,{withFileTypes:true})){const f=path.join(d,e.name),n=pre+e.name;if(e.isDirectory())await walk(f,n+'/');else map.set(n,await readFile(f));}}await walk(root);
  const type={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript'},server=createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(!u.pathname.startsWith(base)){res.writeHead(404);res.end();return;}const rel=u.pathname.slice(base.length),file=rel.endsWith('/')?rel+'index.html':rel,raw=map.get(file);if(!raw){res.writeHead(404);res.end();return;}const ext=path.extname(file),body=gzipSync(raw);res.writeHead(200,{'Content-Type':type[ext]??'application/octet-stream','Content-Encoding':'gzip','Content-Length':body.length,'Cache-Control':ext==='.html'?'no-store':'public,max-age=60'});res.end(body);});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+base,ctx=await browser.newContext(),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  try{const journey=[];for(const scope of ['ja-words','ar-words','ja-words','ar-archive']){
   await p.goto(url+scope+'/_search/');assert.ok(await p.locator('#search-query').isVisible());
   const scripts=await p.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.endsWith('.js')).map(e=>({path:new URL(e.name).pathname,encodedBodySize:e.encodedBodySize,transferSize:e.transferSize})));
   journey.push({scope,scripts});
  }assert.deepEqual(errors,[]);rows.push({base,variant,journey});}
  finally{await ctx.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
 }
}finally{await browser.close();}
console.log(JSON.stringify(rows,null,2));
