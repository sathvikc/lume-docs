// Real installed CLI; original authored 16x16 images, one-page PDF and text.
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,mkdir,readFile,writeFile,readdir,rm,symlink} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:net';
import {request} from 'node:http';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
const [cliArg,fixturesArg,expected,playwrightArg,chromeArg]=process.argv.slice(2);
const cli=path.resolve(cliArg), fixtures=path.resolve(fixturesArg);
assert.ok(['baseline','fixed'].includes(expected));
const mime={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',avif:'image/avif',ico:'image/x-icon',pdf:'application/pdf',txt:'text/plain'};
const sha=b=>createHash('sha256').update(b).digest('hex');
const tmp=await mkdtemp(path.join(os.tmpdir(),'lume-asset-type-'));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const run=(cwd,...args)=>{const r=spawnSync(process.execPath,[cli,...args],{cwd,encoding:'utf8',timeout:20000});assert.equal(r.signal,null);return r;};
async function tree(dir,rel=''){
 const out=[];for(const e of (await readdir(path.join(dir,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const n=path.join(rel,e.name);if(e.isDirectory())out.push(...await tree(dir,n));else out.push([n,sha(await readFile(path.join(dir,n)))]);}return out;
}
async function open(cwd,base,mode){
 const sock=createServer();sock.listen(0,'127.0.0.1');await once(sock,'listening');const port=sock.address().port;await new Promise(r=>sock.close(r));
 const origin=`http://127.0.0.1:${port}`, child=spawn(process.execPath,[cli,mode==='serve'?'serve':'preview',String(port),...(mode==='watch'?['--watch']:[])],{cwd,stdio:['ignore','pipe','pipe']});
 let logs='';child.stdout.on('data',d=>logs+=d);child.stderr.on('data',d=>logs+=d);
 async function until(pred){const end=Date.now()+12000;while(Date.now()<end){if(pred(logs))return;if(child.exitCode!==null)throw Error(logs);await sleep(50);}throw Error('Timed out: '+logs);}
 const close=async()=>{if(child.exitCode===null&&child.signalCode===null){child.kill();await once(child,'exit');}};
 try{await until(s=>s.includes((mode==='serve'?'Serve: ':'Preview: ')+origin+base));}catch(e){await close();throw e;}
 return {origin,base,until,close};
}
function http(origin,p,method='GET'){
 return new Promise((resolve,reject)=>{const r=request(origin,{path:p,method,timeout:10000},res=>{const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}));});r.on('error',reject);r.on('timeout',()=>r.destroy(Error('HTTP timeout')));r.end();});
}
const browser=playwrightArg&&chromeArg?await (await import(pathToFileURL(path.resolve(playwrightArg)))).chromium.launch({executablePath:path.resolve(chromeArg),args:['--disable-dev-shm-usage','--no-sandbox']}):null;
const receipt={version:run(tmp,'--version').stdout.trim(),fixtures:{},mounts:{}};
try{
 for(const base of ['/','/package/']){
  const cwd=path.join(tmp,base==='/'?'root':'sub');await mkdir(path.join(cwd,'docs/assets'),{recursive:true});
  const byName=new Map();let page='# Local asset examples\n\n';
  for(const [ext,type] of Object.entries(mime)){
   const bytes=await readFile(path.join(fixtures,'asset.'+ext));receipt.fixtures[ext]=sha(bytes);
   for(const [label,suffix] of [['lower',ext],['upper',ext.toUpperCase()],['mixed',ext[0].toUpperCase()+ext.slice(1)]]){
    const name=`assets/${label}-${ext}.${suffix}`;await writeFile(path.join(cwd,'docs',name),bytes);byName.set(name,{bytes,type,label});
    page+=type.startsWith('image/')?`![${label} ${ext}](${name})\n\n`:`[${label} ${ext}](${name})\n\n`;
   }
  }
  const sourceText='/* literal source example */\nconsole.log("not executable");\n';await writeFile(path.join(cwd,'sample.JS'),sourceText);
  await writeFile(path.join(cwd,'logo.PNG'),await readFile(path.join(fixtures,'asset.png')));
  await writeFile(path.join(cwd,'theme.CSS'),'body { color: inherit; }\n');
  page+='[Example source](/_downloads/sample.JS/source.txt)\n';await writeFile(path.join(cwd,'docs/index.md'),page);
  await writeFile(path.join(cwd,'lume.config.mjs'),`export default ${JSON.stringify({base,theme:{logo:'logo.PNG',favicon:'logo.PNG',css:'theme.CSS'},downloads:['sample.JS']})};\n`);
  assert.equal(run(cwd,'check').status,0);assert.equal(run(cwd,'build').status,0);
  const out=path.join(cwd,'dist-docs'),frozen=await tree(out),rows=[];
  for(const [name,{bytes}] of byName)assert.deepEqual(await readFile(path.join(out,name)),bytes);
  const manual=['Manual.HTML','Manual.JS','Manual.CSS'];
  for(const mode of ['preview','watch','serve']){
   const s=await open(cwd,base,mode);
   try{
    for(const name of manual)await writeFile(path.join(out,name),'<article>literal manual output</article>');
    // Every source file, generated themes, inert source download and ordinary HTML.
    const theme=(await readdir(path.join(out,'_lume'))).filter(n=>n.startsWith('custom-'));
    const checks=[...byName.entries(),...theme.map(n=>['_lume/'+n,{type:n.endsWith('.png')?'image/png':'text/css; charset=utf-8',label:'generated'}]),['_downloads/sample.JS/source.txt',{type:'text/plain',label:'download'}],['index.html',{type:'text/html; charset=utf-8',label:'reading'}]];
    for(const [name,info] of checks){
     const g=await http(s.origin,base+name),h=await http(s.origin,base+name,'HEAD');const type=expected==='baseline'&&['upper','mixed'].includes(info.label)?'application/octet-stream':info.type;
     assert.equal(g.status,200);assert.equal(h.status,200);assert.equal(g.headers['content-type'],type,`${mode} ${name}`);assert.equal(h.headers['content-type'],type);assert.equal(g.headers['x-content-type-options'],'nosniff');assert.equal(h.headers['x-content-type-options'],'nosniff');assert.equal(h.body.length,0);
     const disk=await readFile(path.join(out,name));if(mode==='watch'&&info.label==='reading')assert.match(g.body.toString(),/data-lume-preview-refresh/);else assert.deepEqual(g.body,disk);
     assert.equal(Boolean(g.headers['x-lume-preview-revision']),mode==='watch'&&info.label==='reading');assert.equal(Boolean(h.headers['x-lume-preview-revision']),mode==='watch'&&info.label==='reading');
     rows.push({mode,name,type,head:h.headers['content-type'],sha:sha(disk),refresh:Boolean(g.headers['x-lume-preview-revision'])});
    }
    for(const name of manual){const g=await http(s.origin,base+name),h=await http(s.origin,base+name,'HEAD');assert.equal(g.status,mode==='serve'?404:200);assert.equal(h.status,g.status);assert.equal(g.headers['content-type'],mode==='serve'?'text/html; charset=utf-8':'application/octet-stream');assert.equal(h.headers['content-type'],g.headers['content-type']);assert.equal(Boolean(g.headers['x-lume-preview-revision']),false);if(mode!=='serve')assert.deepEqual(g.body,await readFile(path.join(out,name)));}
    for(const route of ['assets/upper-png.png','assets/%2fupper-png.PNG','assets/%5cupper-png.PNG','assets/%2e%2e/upper-png.PNG','assets/absent.PNG']){const g=await http(s.origin,base+route),h=await http(s.origin,base+route,'HEAD');assert.equal(g.status,404);assert.equal(h.status,404);}
    if(mode==='watch'){
     const name='assets/upper-txt.TXT', location=path.join(cwd,'docs',name), original=byName.get(name).bytes, revised=Buffer.from('Revised uppercase text asset.\n');
     await writeFile(location,revised);await s.until(log=>(log.match(/Preview rebuilt/g)||[]).length===2);
     const g=await http(s.origin,base+name),h=await http(s.origin,base+name,'HEAD');assert.deepEqual(g.body,revised);assert.equal(g.headers['content-type'],expected==='fixed'?'text/plain':'application/octet-stream');assert.equal(h.headers['content-type'],g.headers['content-type']);assert.equal(h.body.length,0);
     await writeFile(location,original);await s.until(log=>(log.match(/Preview rebuilt/g)||[]).length===3);assert.deepEqual(await tree(out),frozen);
     rows.push({mode,editedAsset:name,type:g.headers['content-type'],restored:true});
    }
    if(browser){const ctx=await browser.newContext({javaScriptEnabled:false});const p=await ctx.newPage();let outside=0;await ctx.route('**/*',r=>r.request().url().startsWith(s.origin+'/')?r.continue():(outside++,r.abort()));try{await p.goto(s.origin+base);const pictures=await p.locator('article img').evaluateAll(imgs=>imgs.map(i=>[i.alt,i.complete,i.naturalWidth,i.naturalHeight]));assert.equal(pictures.length,21);assert.ok(pictures.every(x=>x[1]&&x[2]===16&&x[3]===16));assert.equal(outside,0);rows.push({mode,decodedImages:pictures.length,js:false});}finally{await ctx.close();}}
   }finally{for(const name of manual)await rm(path.join(out,name),{force:true});await s.close();}
   assert.deepEqual(await tree(out),frozen);
  }
  for(const name of ['denied.HTML','denied.JS','denied.CSS','denied.SVG']){await writeFile(path.join(cwd,'docs',name),'not a supported source');assert.equal(run(cwd,'build').status,1);assert.deepEqual(await tree(out),frozen);await rm(path.join(cwd,'docs',name));}
  const outside=path.join(cwd,'private.txt');await writeFile(outside,'private sentinel');await symlink(outside,path.join(cwd,'docs','leak.TXT'));assert.equal(run(cwd,'build').status,1);assert.deepEqual(await tree(out),frozen);await rm(path.join(cwd,'docs','leak.TXT'));
  receipt.mounts[base]={files:frozen,rows,negativeControls:'wrong-case/encoded/unknown routes, manually added uppercase active files, unsupported sources and symlink; no writes on failed build'};
 }
 console.log(JSON.stringify(receipt,null,2));
}finally{await browser?.close();await rm(tmp,{recursive:true,force:true});}
