// Run against an installed lume-docs 0.44.8 CLI. All input is authored test data.
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,readdir,rename,rm} from 'node:fs/promises';
import {spawn,spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import {createHash} from 'node:crypto';
import {resolve,join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
const cli=resolve(process.argv[2]||'');
const {serve}=await import(pathToFileURL(join(dirname(cli),'index.js')));
const parent=await mkdtemp(join(tmpdir(),'lume-draft-audit-'));
const token='DRAFT_ONLY_WITNESS_5471',asset='DRAFT_ASSET_WITNESS_5471';
const draft=`---\ntitle: ${token}\ndraft: true\n---\n\n# ${token}\n\n[Attachment](draft-asset.txt)\n`;
const hash=b=>createHash('sha256').update(b).digest('hex');
async function inventory(dir,rel=''){
 const o={};for(const e of (await readdir(join(dir,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
  const name=rel+e.name;if(e.isDirectory())Object.assign(o,await inventory(dir,name+'/'));else o[name]=hash(await readFile(join(dir,name)));
 }return o;
}
async function freePort(){const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
async function wait(fn){for(let n=0;n<100;n++){if(await fn())return;await sleep(100);}throw Error('Timed out');}
const rows=[];
try{
 for(const base of ['/','/pkg/']){
  const root=join(parent,base==='/'?'root':'sub');await mkdir(join(root,'docs'),{recursive:true});await mkdir(join(root,'unpublished'));
  const put=(name,body)=>writeFile(join(root,name),body),read=name=>readFile(join(root,'dist-docs',name),'utf8');
  const cfg={source:'docs',base,siteUrl:'https://docs.example.invalid'+base,sitemap:true,search:'body',frontmatter:true,redirects:{'/old/':'/public/'}};
  const config=options=>put('lume.config.mjs','export default '+JSON.stringify({...cfg,...options}));
  await config({});await put('docs/index.md','# Welcome\n\n[Public](public.md)');await put('docs/public.md','# Published\n\nVisible body.');
  function run(args,expected){const x=spawnSync(process.execPath,[cli,...args],{cwd:root,encoding:'utf8',timeout:15000});assert.equal(x.status,expected,x.stderr||x.stdout);return (x.stderr||x.stdout).trim();}
  const baselineCheck=run(['check','--all-links'],0);run(['build'],0);
  const output=join(root,'dist-docs'),baseFiles=await inventory(output);
  // Actual ordinary inventory copies permitted assets even with no reading-page link.
  await put('docs/draft-asset.txt',asset);run(['build'],0);assert.equal(await read('draft-asset.txt'),asset);
  const leakedAssetFiles=await inventory(output);assert.ok(leakedAssetFiles['draft-asset.txt']);
  // Restore clean baseline then test refused draft + asset does not replace output.
  await rm(join(root,'docs/draft-asset.txt'));run(['build'],0);assert.deepEqual(await inventory(output),baseFiles);
  await put('docs/draft.md',draft);await put('docs/draft-asset.txt',asset);
  const errors=[run(['check'],1),run(['check','--all-links'],1),run(['build'],1),run(['serve','0'],1)];
  assert.ok(errors.every(x=>x.includes('draft content is not supported')));
  await assert.rejects(serve(cfg,root,{port:0,prerender:['/public/']}),/draft content is not supported/);
  assert.deepEqual(await inventory(output),baseFiles);
  // No flag: raw Markdown default intentionally does not interpret metadata.
  await config({frontmatter:false});run(['build'],0);assert.match(await read('draft/index.html'),/draft: true/);assert.match(await read('_search/index.html'),new RegExp(token));
  // Explicit private folder outside configured publishing source (not a security sandbox).
  await rename(join(root,'docs/draft.md'),join(root,'unpublished/draft.md'));
  await rename(join(root,'docs/draft-asset.txt'),join(root,'unpublished/draft-asset.txt'));
  await config({});run(['check','--all-links'],0);run(['build'],0);assert.deepEqual(await inventory(output),baseFiles);
  for(const file of ['index.html','public/index.html','_search/index.html','manifest.json','sitemap.xml','redirects.json']){
   const s=await read(file);assert.ok(!s.includes(token)&&!s.includes(asset)&&!s.includes('draft-asset.txt'));
  }
  const handle=await serve(cfg,root,{port:0,prerender:['/public/']});
  try{for(const [file,status] of [['',200],['public/',200],['old/',200],['_search/',200],['draft/',404],['draft-asset.txt',404],['unpublished/draft.md',404]]){
   const url=new URL(base+file,handle.url),r=await fetch(url),h=await fetch(url,{method:'HEAD'});assert.equal(r.status,status,file);assert.equal(h.status,status,file);assert.equal((await h.arrayBuffer()).byteLength,0);const body=await r.text();assert.ok(!body.includes(token)&&!body.includes(asset));
  }}finally{await handle.close();}
  // Separate source is the policy; watched invalid edit retains last-good bytes.
  let watchRecovery;
  const p=await freePort(),child=spawn(process.execPath,[cli,'preview',String(p),'--watch'],{cwd:root,stdio:['ignore','pipe','pipe']});let log='';child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
  try{
   await wait(()=>log.includes('Preview:'));
   const initialSuccesses=log.split('Preview rebuilt:').length-1;
   assert.ok(initialSuccesses>=1);
   const failureCursor=log.length;
   const url='http://127.0.0.1:'+p+base+'public/';
   await put('docs/public.md','---\ndraft: true\n---\n\n# '+token);
   await wait(()=>log.slice(failureCursor).includes('Preview rebuild failed:'));
   assert.deepEqual(await inventory(output),baseFiles);
   const r=await fetch(url);assert.equal(r.status,200);assert.match(await r.text(),/Visible body/);
   const recoveryCursor=log.length;
   await put('docs/public.md','# Published\n\nRecovered visible body.');
   await wait(()=>log.slice(recoveryCursor).includes('Preview rebuilt:'));
   const recovered=await fetch(url);assert.equal(recovered.status,200);assert.match(await recovered.text(),/Recovered visible body/);
   const recoveredFiles=await inventory(output);assert.notEqual(recoveredFiles['public/index.html'],baseFiles['public/index.html']);
   const restoreCursor=log.length;
   await put('docs/public.md','# Published\n\nVisible body.');
   await wait(()=>log.slice(restoreCursor).includes('Preview rebuilt:'));
   assert.deepEqual(await inventory(output),baseFiles);
   const restored=await fetch(url);assert.equal(restored.status,200);const body=await restored.text();assert.match(body,/Visible body/);assert.doesNotMatch(body,/Recovered visible body/);
   watchRecovery={initialSuccesses,failedEditConfirmed:true,recoveredFileSha256:recoveredFiles['public/index.html'],recoveredHttp:true,restoredHttp:true,newSuccesses:log.split('Preview rebuilt:').length-1-initialSuccesses};
   assert.equal(watchRecovery.newSuccesses,2);
  }finally{child.kill();await new Promise(r=>child.once('exit',r));}
  rows.push({base,baselineCheck,files:baseFiles,unlinkedAssetPublished:leakedAssetFiles['draft-asset.txt'],draftRefusal:errors,frontmatterOffPublishes:true,restoredOutputExact:true,excludedHttpGetHeadPairs:7,watchRefusedAndLastGoodStillServed:true,watchRecoveryExact:true,watchRecovery});
 }
 console.log(JSON.stringify({node:process.version,package:JSON.parse(await readFile(join(dirname(cli),'../package.json'),'utf8')).version,rows},null,2));
}finally{await rm(parent,{recursive:true,force:true});}
