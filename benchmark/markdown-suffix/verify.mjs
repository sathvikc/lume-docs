import assert from 'node:assert/strict';
import {cp,mkdtemp,mkdir,readFile,readdir,rename,rm,writeFile} from 'node:fs/promises';
import {spawn,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {gzipSync,brotliCompressSync} from 'node:zlib';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
const [oldPkg,newPkg,linenoise,jsonschema,evidence]=process.argv.slice(2).map(p=>path.resolve(p));
const sha=b=>createHash('sha256').update(b).digest('hex');
const walk=async root=>(await readdir(root,{recursive:true,withFileTypes:true})).filter(e=>e.isFile()).map(e=>path.relative(root,path.join(e.parentPath,e.name))).sort();
const content=async root=>Object.fromEntries(await Promise.all((await walk(root)).map(async f=>{const b=await readFile(path.join(root,f));return [f,{sha:sha(b),bytes:b.length,gzip:gzipSync(b).length,brotli:brotliCompressSync(b).length}]})));
const run=(pkg,root,...args)=>{const start=performance.now(),r=spawnSync(process.execPath,[path.join(pkg,'src/cli.js'),...args],{cwd:root,encoding:'utf8'});return {status:r.status,stdout:r.stdout.trim(),stderr:r.stderr.trim(),ms:Math.round(performance.now()-start)}};
const good=r=>assert.equal(r.status,0,r.stderr);const bad=r=>assert.equal(r.status,1,r.stderr);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
const temp=await mkdtemp(path.join(tmpdir(),'lume-suffix-proof-'));await mkdir(evidence,{recursive:true});
const receipt={browser:browser.version(),fixtures:[],pin:{linenoise:'a473823d74b93eab2ba83480df16ed37617493f2',jsonschema:'5a5c66f97991f6491d976e35ae7f748ec423ba60'}};
try{
for(const fixture of [{name:'linenoise',src:linenoise,entry:'/',files:['README.markdown']},{name:'jsonschema',src:path.join(jsonschema,'docs'),entry:'/configuration/',files:null}])for(const base of ['/','/project/']){
 const root=await mkdtemp(path.join(temp,fixture.name)),source=path.join(root,'source');await mkdir(source);
 const files=fixture.files??(await walk(fixture.src)).filter(f=>f.endsWith('.markdown'));
 for(const f of files){await mkdir(path.dirname(path.join(source,f)),{recursive:true});await cp(path.join(fixture.src,f),path.join(source,f));}
 const cfg={title:fixture.name,source:'source',base,entry:fixture.entry,search:true};await writeFile(path.join(root,'lume.config.mjs'),'export default '+JSON.stringify(cfg));
 const oldInspect=run(oldPkg,root,'inspect','source','--json'),oldCheck=run(oldPkg,root,'check');good(oldInspect);bad(oldCheck);
 const newInspect=run(newPkg,root,'inspect','source','--json'),newCheck=run(newPkg,root,'check');good(newInspect);good(newCheck);
 assert.equal(JSON.parse(oldInspect.stdout).counts['unsupported-document'],files.length);assert.equal(JSON.parse(newInspect.stdout).counts.markdown,files.length);
 const newBuild=run(newPkg,root,'build');good(newBuild);const generated=await content(path.join(root,'dist-docs'));
 // All authored sources remain exact. Deliver static output and request-time/pre-rendered output side by side.
 const {serve}=await import(pathToFileURL(path.join(newPkg,'src/index.js')));
 const native=await serve(cfg,root,{port:0}),prerender=await serve(cfg,root,{port:0,prerender:[fixture.entry]});
 const port=17191;const preview=spawn(process.execPath,[path.join(newPkg,'src/cli.js'),'preview',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('preview timeout')),10000);preview.stdout.once('data',()=>{clearTimeout(timer);resolve()});preview.on('exit',code=>reject(Error('preview exit '+code)));});
 const origins=[`http://127.0.0.1:${port}`,new URL(native.url).origin,new URL(prerender.url).origin];let httpPairs=0,links=0,searchActivations=0;const screenshots=[];
 try{
 const urls=Object.keys(generated).filter(f=>!f.startsWith('.')).map(f=>base+(f.endsWith('index.html')?f.slice(0,-10):f));
 for(const origin of origins)for(const url of urls){const get=await fetch(origin+url),head=await fetch(origin+url,{method:'HEAD'});assert.equal(head.status,get.status);assert.equal((await head.arrayBuffer()).byteLength,0);const p=url.slice(base.length),key=p===''||p.endsWith('/')?p+'index.html':p;assert.equal(sha(Buffer.from(await get.arrayBuffer())),generated[key].sha);httpPairs++;}
 for(const [i,origin] of origins.entries()){
 const page=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:844}});
 try{await page.goto(origin+base.slice(0,-1)+fixture.entry);assert.equal(await page.locator('main article h1').count(),1);
 if(fixture.name==='jsonschema'){const link=page.locator('main article a[href="'+base+'install/"]').first();assert.ok(await link.count());await link.click();assert.equal(new URL(page.url()).pathname,base+'install/');const back=page.locator('main article a[href="'+base+'configuration/"]').first();assert.ok(await back.count());await back.click();assert.equal(new URL(page.url()).pathname,base+'configuration/');links+=2;}
 if(i===0){const filename=fixture.name+(base==='/'?'':'-mounted')+'.png';const bytes=await page.screenshot({path:path.join(evidence,filename)});screenshots.push({filename,sha:sha(bytes)});}
 }finally{await page.close();}
 const searchPage=await browser.newPage({viewport:{width:390,height:844}});
 try{await searchPage.goto(origin+base.slice(0,-1)+fixture.entry+'_search/');await searchPage.getByRole('searchbox').fill(fixture.name==='jsonschema'?'Installing Dependencies':'Linenoise');
 const target=searchPage.locator('#search-results a[href="'+base+(fixture.name==='jsonschema'?'install/':'')+'"]').first();await target.waitFor();await target.click();assert.equal(new URL(searchPage.url()).pathname,base+(fixture.name==='jsonschema'?'install/':''));searchActivations++;
 }finally{await searchPage.close();}}
 }finally{preview.kill();await Promise.all([native.close(),prerender.close()]);}
 // Old release's rename workaround; exact raw Markdown fails unless authored relative targets also change.
 for(const f of files)await rename(path.join(source,f),path.join(source,f.replace(/\.markdown$/,'.md')));
 const renameOnly=run(oldPkg,root,'check');if(fixture.name==='jsonschema')bad(renameOnly);else good(renameOnly);
 let changedReferences=0;for(const f of files){const p=path.join(source,f.replace(/\.markdown$/,'.md')),body=await readFile(p,'utf8');const next=body.replace(/\.markdown(?=[)#])/g,()=>{changedReferences++;return '.md'});if(next!==body)await writeFile(p,next);}
 const oldBuild=run(oldPkg,root,'build');good(oldBuild);const migrated=await content(path.join(root,'dist-docs'));
 assert.deepEqual(Object.keys(generated),Object.keys(migrated));const diff=Object.keys(generated).filter(f=>generated[f].sha!==migrated[f].sha);
 const timing=[];for(let i=0;i<5;i++){const row={};for(const [label,pkg] of (i%2?[['new',newPkg],['old',oldPkg]]:[['old',oldPkg],['new',newPkg]])){const r=run(pkg,root,'build');good(r);row[label]=r.ms;}timing.push(row);}
 assert.deepEqual(await content(path.join(root,'dist-docs')),migrated);
 receipt.fixtures.push({name:fixture.name,base,sourceFiles:files.length,sourceHashes:Object.fromEntries(await Promise.all(files.map(async f=>[f,sha(await readFile(path.join(fixture.src,f)))]))),oldCheck,renameOnly,changedReferences,newCheck,newBuild,oldBuild,oldInspect:JSON.parse(oldInspect.stdout).counts,newInspect:JSON.parse(newInspect.stdout).counts,generatedFiles:Object.keys(generated).length,changedGeneratedFiles:diff,generated,migrated,httpPairs,links,searchActivations,timing,screenshots});
 console.log(fixture.name,base,files.length,'pages',httpPairs,'GET/HEAD',diff.length,'output diffs',changedReferences,'link rewrites avoided');
}
 await writeFile(path.join(evidence,'receipt.json'),JSON.stringify(receipt,null,2)+'\n');
}finally{await browser.close();await rm(temp,{recursive:true,force:true});}
