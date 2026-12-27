// Installed static/HTTP/prerender/authoring parity on frozen real sources.
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,mkdir,cp,readFile,writeFile,readdir,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gzipSync,brotliCompressSync} from 'node:zlib';
import {createServer} from 'node:net';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
const [oldCli,newCli,repo,realRoot,realMounted,ssr]=process.argv.slice(2).map(s=>path.resolve(s));
const tmp=await mkdtemp(path.join(os.tmpdir(),'lume-ssr-pin-'));
const sha=b=>createHash('sha256').update(b).digest('hex');const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function tree(dir,rel=''){
 const out=[];for(const e of (await readdir(path.join(dir,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const file=path.join(rel,e.name);if(e.isDirectory())out.push(...await tree(dir,file));else{const data=await readFile(path.join(dir,file));out.push({file,bytes:data.length,sha:sha(data)});}}return out;
}
function run(cli,command,cwd,base){const r=spawnSync(process.execPath,[cli,command],{cwd,env:{...process.env,LUME_DOCS_BASE:base},encoding:'utf8',timeout:30000});assert.equal(r.status,0,r.stderr);return {stdout:r.stdout.trim(),stderr:r.stderr.trim()};}
async function open(cli,cwd,base,entry,mode){
 let args,port;if(mode==='prerender'){
  const script=path.join(cwd,'run-prerender.mjs');await writeFile(script,`import {serve} from ${JSON.stringify(pathToFileURL(path.resolve(cli,'../index.js')).href)};import config from './lume.config.mjs';const h=await serve(config,process.cwd(),{port:0,prerender:[${JSON.stringify(entry)}]});console.log('Serve: '+h.url);process.once('SIGTERM',()=>h.close());`);args=[script];
 }else{
  const sock=createServer();sock.listen(0,'127.0.0.1');await once(sock,'listening');port=sock.address().port;await new Promise(r=>sock.close(r));args=[cli,mode==='serve'?'serve':'preview',String(port),...(mode==='watch'?['--watch']:[])];
 }
 const child=spawn(process.execPath,args,{cwd,env:{...process.env,LUME_DOCS_BASE:base},stdio:['ignore','pipe','pipe']});let logs='';child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);
 async function until(pred){const end=Date.now()+20000;while(Date.now()<end){if(pred(logs))return;if(child.exitCode!==null)throw Error(logs);await pause(50);}throw Error('Timed out: '+logs);}
 const close=async()=>{if(child.exitCode===null&&child.signalCode===null){child.kill();await once(child,'exit');}};
 try{await until(s=>/http:\/\/127\.0\.0\.1:\d+\//.test(s));}catch(e){await close();throw e;}
 const url=/http:\/\/127\.0\.0\.1:\d+[^\s]*/.exec(logs)[0],origin=new URL(url).origin;assert.equal(new URL(url).pathname,base.slice(0,-1)+entry);
 return {origin,until,close};
}
const route=(base,file)=>base+file.split('/').map(encodeURIComponent).join('/');
async function pair(server,base,file,expected,status=200){
 const url=server.origin+route(base,file),g=await fetch(url),h=await fetch(url,{method:'HEAD'});assert.equal(g.status,status,file);assert.equal(h.status,status,file);assert.equal(g.headers.get('content-type'),h.headers.get('content-type'));assert.equal(g.headers.get('x-content-type-options'),'nosniff');assert.equal(h.headers.get('x-content-type-options'),'nosniff');const body=Buffer.from(await g.arrayBuffer());assert.equal(sha(body),expected,file);assert.equal((await h.arrayBuffer()).byteLength,0);return g.headers.get('content-type');
}
const cases=[['lume-js','/',realRoot,'/docs/'],['lume-js','/lume-js/',realMounted,'/docs/'],['own','/',null,'/'],['own','/lume-docs/',null,'/'],['ssr','/',ssr,'/'],['ssr','/lume-ssr/',ssr,'/']];const receipt={};
try{
 for(const [name,base,source,entry] of cases){let frozen,reference;const variants={};
  for(const [label,cli] of [['old',oldCli],['new',newCli]]){
   const cwd=path.join(tmp,name+'-'+(base==='/'?'root':'sub')+'-'+label);await mkdir(cwd);
   if(name==='lume-js'){await cp(path.join(source,'content'),path.join(cwd,'content'),{recursive:true});await cp(path.join(source,'lume.config.mjs'),path.join(cwd,'lume.config.mjs'));}
   else if(name==='ssr'){for(const f of ['generated-content','lume.config.mjs','theme.css'])await cp(path.join(source,f),path.join(cwd,f),{recursive:true});}
   else{await cp(path.resolve(oldCli,'../../content'),path.join(cwd,'content'),{recursive:true});for(const f of ['site','vendor'])await cp(path.join(repo,f),path.join(cwd,f),{recursive:true});const cfg=(await readFile(path.join(repo,'lume.config.mjs'),'utf8')).replace("from 'lume-docs'",'from '+JSON.stringify(pathToFileURL(path.resolve(cli,'../index.js')).href));await writeFile(path.join(cwd,'lume.config.mjs'),cfg);}
   const check=run(cli,'check',cwd,base),build=run(cli,'build',cwd,base),out=path.join(cwd,'dist-docs'),files=await tree(out);if(frozen)assert.deepEqual(files,frozen);else frozen=files;
   const js={count:0,raw:0,gzip:0,brotli:0};for(const f of files.filter(f=>f.file.endsWith('.js'))){const b=await readFile(path.join(out,f.file));js.count++;js.raw+=b.length;js.gzip+=gzipSync(b).length;js.brotli+=brotliCompressSync(b).length;}
   const publicFiles=files.filter(f=>!f.file.split('/').some(p=>p.startsWith('.'))),headers={};
   for(const mode of ['preview','serve']){const server=await open(cli,cwd,base,entry,mode);try{const types=[];for(const f of publicFiles)types.push([f.file,await pair(server,base,f.file,f.sha,mode==='serve'&&f.file==='404.html'?404:200)]);headers[mode]={pairs:types.length,types};const missing=publicFiles.find(f=>f.file==='404.html');await pair(server,base,'missing-route/',missing.sha,404);}finally{await server.close();}}
   const pre=await open(cli,cwd,base,entry,'prerender');try{
    const entryFile=entry.slice(1)+'index.html', selected=files.find(f=>f.file===entryFile),unselected=files.find(f=>f.file.endsWith('/index.html')&&f.file!==entryFile&&!f.file.includes('_search'));
    const checked=[selected,unselected,files.find(f=>f.file==='_lume/site.css'),files.find(f=>f.file==='404.html')];assert.ok(checked.every(Boolean));for(const f of checked)await pair(pre,base,f.file,f.sha,f.file==='404.html'?404:200);headers.prerender={pairs:checked.length,files:checked.map(f=>f.file)};
   }finally{await pre.close();}
   let watch=null;
   if(name==='own'){
    const w=await open(cli,cwd,base,entry,'watch'),source=path.join(cwd,'content/guide/install.md'),original=await readFile(source,'utf8'),url=w.origin+base+'guide/install/';
    try{const initial=await (await fetch(url)).text();assert.match(initial,/data-lume-preview-refresh/);
     await writeFile(source,original+'\n\n## Pin watch proof\n');await w.until(s=>(s.match(/Preview rebuilt/g)||[]).length===2);const stable=await (await fetch(url)).text();assert.match(stable,/Pin watch proof/);const snapshot=await tree(out);
     await writeFile(source,original+'\n\n[Invalid](never-found.md)\n');await w.until(s=>s.includes('Preview rebuild failed'));assert.deepEqual(await tree(out),snapshot);assert.equal(await (await fetch(url)).text(),stable);
     await writeFile(source,original);await w.until(s=>(s.match(/Preview rebuilt/g)||[]).length===3);assert.deepEqual(await tree(out),files);watch={edited:true,failedRetained:true,restored:true};
    }finally{await w.close();}
   }
   const compact={check,build,bytes:files.reduce((n,f)=>n+f.bytes,0),js,previewPairs:headers.preview.pairs,servePairs:headers.serve.pairs,prerender:headers.prerender,watch};
   const comparable={compact,headers};if(reference)assert.deepEqual(comparable,reference);else reference=comparable;variants[label]=compact;
   assert.deepEqual(await tree(out),files);
  }
  receipt[name+' '+base]={files:frozen,variants};console.error(name,base,frozen.length);
 }
 console.log(JSON.stringify(receipt,null,2));
}finally{await rm(tmp,{recursive:true,force:true});}
