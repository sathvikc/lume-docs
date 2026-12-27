import assert from 'node:assert/strict';
import {mkdir,cp,readFile,writeFile,readdir} from 'node:fs/promises';
import {createServer} from 'node:net';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const [corpus,work,pkg,pw,chrome]=process.argv.slice(2).map(p=>path.resolve(p)),{chromium}=await import(pathToFileURL(pw)),browser=await chromium.launch({executablePath:chrome,chromiumSandbox:true}),rows=[];
const sha=b=>createHash('sha256').update(b).digest('hex'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function stamp(dir,rel=''){let rows=[];for(const e of(await readdir(path.join(dir,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const n=rel+e.name;if(e.isDirectory())rows.push(...await stamp(dir,n+'/'));else rows.push([n,sha(await readFile(path.join(dir,n)))]);}return rows;}
const wait=async p=>{const end=performance.now()+25000;while(!await p()){assert.ok(performance.now()<end,'watch timeout');await sleep(40);}};
try{
 for(const [mount,base] of [['root','/'],['sub','/project/']]){
  const root=path.join(work,mount);await mkdir(root,{recursive:true});await cp(path.join(corpus,mount),root,{recursive:true});
  const md=path.join(root,'ar-words/structs.md'),original=await readFile(md),out=path.join(root,'dist-docs'),srv=createServer();await new Promise(r=>srv.listen(0,'127.0.0.1',r));const port=srv.address().port;await new Promise(r=>srv.close(r));
  const child=spawn(process.execPath,[path.join(pkg,'src/cli.js'),'preview',String(port),'--watch'],{cwd:root,stdio:['ignore','pipe','pipe']});let log='';child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);const rebuilds=()=>log.split('Preview rebuilt:').length-1;
  const ctx=await browser.newContext({viewport:{width:320,height:800}}),p=await ctx.newPage(),url='http://127.0.0.1:'+port+base+'ar-words/_search/';
  async function query(){await p.goto(url);await p.locator('#search-query').fill('اختبار موثق خاص');await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));return p.locator('#search-results>li:not([hidden]) a').evaluateAll(ns=>ns.map(n=>n.getAttribute('href')));}
  try{
   await wait(()=>log.includes('Preview: '));const initial=await stamp(out);assert.deepEqual(await query(),[]);
   // An actual current heading must be absent from the restricted archived
   // collection, rather than just testing a query absent everywhere.
   const archive='http://127.0.0.1:'+port+base+'ar-archive/_search/';
   for(const [target,positive] of [[url,true],[archive,false]]){
    await p.goto(target);await p.locator('#search-query').fill('المطابقات شاملة');await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const count=await p.locator('#search-results>li:not([hidden])').count();assert.equal(count>0,positive);
   }
   const prior=rebuilds(),start=performance.now();await writeFile(md,Buffer.concat([original,Buffer.from('\n\nاختبار مُوَثَّق خاص.\n')]));await wait(()=>rebuilds()>prior);const rebuildMs=performance.now()-start;
   const hits=await query();assert.ok(hits.some(h=>h.startsWith(base+'ar-words/structs/')));const edited=await stamp(out);
   const length=log.length;await writeFile(md,Buffer.concat([original,Buffer.from('\n\n[broken](missing.md)\n')]));await wait(()=>log.slice(length).includes('Preview rebuild failed'));assert.deepEqual(await stamp(out),edited);assert.deepEqual(await query(),hits);
   const beforeRestore=rebuilds();await writeFile(md,original);await wait(()=>rebuilds()>beforeRestore);assert.deepEqual(await stamp(out),initial);assert.deepEqual(await query(),[]);
   rows.push({base,files:initial.length,rebuildMs,hits,archiveIsolated:true,lastGood:true,restoredExact:true});
  }finally{await ctx.close();await writeFile(md,original);child.kill();await new Promise(r=>child.once('exit',r));}
 }
}finally{await browser.close();}
console.log(JSON.stringify(rows,null,2));
