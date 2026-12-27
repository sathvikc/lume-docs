// Targeted A/A smoke: actual own site with two independent installs,
// original and byte-identical re-copied SSR closure. No product code changes.
import assert from'node:assert/strict';import{cp,mkdir,writeFile,readFile,readdir,symlink}from'node:fs/promises';import{spawnSync}from'node:child_process';import{createHash}from'node:crypto';import{gzipSync,brotliCompressSync}from'node:zlib';import{pathToFileURL}from'node:url';import path from'node:path';
const [source,work,oldPkg,newPkg,pw,chrome]=process.argv.slice(2).map(p=>path.resolve(p)),{chromium}=await import(pathToFileURL(pw)),browser=await chromium.launch({executablePath:chrome,headless:true,chromiumSandbox:true});
const sha=b=>createHash('sha256').update(b).digest('hex'),size=b=>({raw:b.length,gzip:gzipSync(b).length,brotli:brotliCompressSync(b).length});
async function inventory(dir,rel=''){let a=[];for(const e of(await readdir(path.join(dir,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const name=rel+e.name;if(e.isDirectory())a.push(...await inventory(dir,name+'/'));else{const b=await readFile(path.join(dir,name));a.push({name,sha:sha(b),...size(b)});}}return a;}
const rows=[];
try{
 for(const base of ['/','/lume-docs/']){
  const snapshot=[],modes=[];
  for(const [label,pkg] of [['baseline',oldPkg],['closure',newPkg]]){
   const dir=path.join(work,base==='/'?'root':'sub',label);await mkdir(dir,{recursive:true});
   for(const f of ['content','site','vendor/lume-js'])await cp(path.join(source,f),path.join(dir,f),{recursive:true});
   const conf=(await readFile(path.join(source,'lume.config.mjs'),'utf8')).replace("process.env.LUME_DOCS_BASE ?? '/'",JSON.stringify(base)).replace('process.env.LUME_DOCS_SITE_URL',JSON.stringify('https://docs.example.invalid'+base));
   await writeFile(path.join(dir,'lume.config.mjs'),conf);await symlink(path.dirname(pkg),path.join(dir,'node_modules'));
   const run=action=>{const t=performance.now(),r=spawnSync(process.execPath,[path.join(pkg,'src/cli.js'),action],{cwd:dir,encoding:'utf8',timeout:60000});assert.equal(r.status,0,r.stderr);return{ms:performance.now()-t,report:r.stdout.trim()};};
   const check=run('check'),build=run('build'),files=await inventory(path.join(dir,'dist-docs'));snapshot.push(files);
   const {serve}=await import(pathToFileURL(path.join(pkg,'src/index.js'))),cfg=(await import(pathToFileURL(path.join(dir,'lume.config.mjs')))).default,requests=[];
   for(const prerender of [[],['/','/examples/counter/']]){
    const t=performance.now(),h=await serve(cfg,dir,{port:0,prerender}),startupMs=performance.now()-t,origin=new URL(h.url).origin;
    try{
     const timings=[];
     for(const f of files.filter(f=>!f.name.startsWith('.'))){
      const route=base+(f.name.endsWith('index.html')?f.name.slice(0,-10):f.name),start=performance.now(),res=await fetch(origin+route),body=Buffer.from(await res.arrayBuffer());timings.push({route,ms:performance.now()-start});
      assert.equal(res.status,f.name==='404.html'?404:200);assert.equal(sha(body),f.sha);
      const head=await fetch(origin+route,{method:'HEAD'});assert.equal(head.status,res.status);assert.equal(head.headers.get('content-length'),res.headers.get('content-length'));assert.equal((await head.arrayBuffer()).byteLength,0);
     }
     const browserRows=[];
     for(const javaScriptEnabled of [false,true]){
      const ctx=await browser.newContext({javaScriptEnabled,viewport:{width:320,height:800}}),p=await ctx.newPage(),errors=[],outside=[];
      p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!r.url().startsWith(origin+'/')&&!r.url().startsWith('about:'))outside.push(r.url());});
      const reading=await p.goto(origin+base+'guide/install/');assert.equal(reading.status(),200);assert.equal(await p.locator('article').count(),1);assert.equal(await p.locator('script').count(),0);
      await p.goto(origin+base+'examples/counter/');const frame=p.frameLocator('iframe');assert.equal(await frame.locator('#value').textContent(),'0');
      if(javaScriptEnabled){await frame.locator('#up').press('Enter');assert.equal(await frame.locator('#value').textContent(),'1');await frame.locator('#reset').click();assert.equal(await frame.locator('#value').textContent(),'0');}
      assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);browserRows.push({javaScriptEnabled,reading:true,counter:true,scriptFreeReading:true});await ctx.close();
     }
     requests.push({prerender,startupMs,files:timings.length,timings,browserRows});
    }finally{await h.close();}
   }
   modes.push({label,check,build,requests});
  }
  assert.deepEqual(snapshot[0],snapshot[1]);const files=snapshot[0],totals=Object.fromEntries(['raw','gzip','brotli'].map(k=>[k,files.reduce((n,f)=>n+f[k],0)]));rows.push({base,files:files.length,totals,outputHash:sha(JSON.stringify(files)),exact:true,modes});
 }
}finally{await browser.close();}
console.log(JSON.stringify(rows,null,2));
