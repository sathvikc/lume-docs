// Actual installed CLI, with no prebuilt directory, on each real fixture.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const [work,cli]=process.argv.slice(2).map(p=>path.resolve(p));
const cases=JSON.parse(await readFile(path.join(work,'cases.json'),'utf8')),results=[];
for(const c of cases){
 const project=path.join(work,c.name,'ssr'),source=path.join(work,c.name,'ssg/dist-docs');
 await assert.rejects(stat(path.join(project,'dist-docs')),{code:'ENOENT'});
 const cfg=(await import(pathToFileURL(path.join(project,'lume.config.mjs')))).default;
 const entry=cfg.entry??cfg.collections?.[0].entry??'/',file=entry.slice(1)+'index.html';
 const expected=await readFile(path.join(source,file)),child=spawn(process.execPath,[cli,'serve','0'],{cwd:project,stdio:['ignore','pipe','pipe']});
 let log='',error='';
 child.stderr.on('data',b=>error+=b);
 try{
  const url=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('CLI startup timeout '+error)),120000);
   child.stdout.on('data',b=>{log+=b;const match=/Serve: (http:\/\/127\.0\.0\.1:\d+\/[^\s]*)/.exec(log);if(match){clearTimeout(timer);resolve(match[1]);}});
   child.once('exit',code=>{clearTimeout(timer);reject(Error('CLI exit '+code+' '+error));});
  });
  assert.equal(new URL(url).pathname,c.base.slice(0,-1)+entry);
  const response=await fetch(url);assert.equal(response.status,200);
  const body=Buffer.from(await response.arrayBuffer());assert.deepEqual(body,expected);
  const css=await fetch(new URL(c.base+'_lume/site.css',url));assert.equal(css.status,200);assert.deepEqual(Buffer.from(await css.arrayBuffer()),await readFile(path.join(source,'_lume/site.css')));
  const missing=await fetch(new URL(c.base+'missing-cli-proof/',url));assert.equal(missing.status,404);
  assert.deepEqual(Buffer.from(await missing.arrayBuffer()),await readFile(path.join(source,'404.html')));
  await assert.rejects(stat(path.join(project,'dist-docs')),{code:'ENOENT'});
  results.push({case:c.name,entry,base:c.base,bodyBytes:body.length,sha:createHash('sha256').update(body).digest('hex'),css:true,missing:404,noOutput:true});
 }finally{child.kill();await new Promise(resolve=>{if(child.exitCode!==null||child.signalCode!==null)resolve();else child.once('exit',resolve);});}
}
console.log(JSON.stringify(results,null,2));
