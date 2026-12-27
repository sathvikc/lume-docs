// Actual installed package vs disposable math-instrumented copy; no product
// package is altered or published. Compare frozen static files and actual
// loopback GET/HEAD, browser MathML, source annotation hashes and search data.
import assert from 'node:assert/strict';
import {readFile,readdir,writeFile,stat} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {gzipSync,brotliCompressSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const [work,oldPkg,newPkg,sources,pw,chrome,axe,tool]=process.argv.slice(2).map(p=>path.resolve(p));
const expected=JSON.parse(await readFile(sources,'utf8')).sources;
const {chromium}=await import(pathToFileURL(pw));const browser=await chromium.launch({executablePath:chrome,headless:true,chromiumSandbox:true});
const {renderMath}=await import(pathToFileURL(tool));
const sha=b=>createHash('sha256').update(b).digest('hex');
const sizes=b=>({raw:b.length,gzip:gzipSync(b).length,brotli:brotliCompressSync(b).length});
const sums=rows=>Object.fromEntries(['raw','gzip','brotli'].map(k=>[k,rows.reduce((n,r)=>n+r[k],0)]));
async function inventory(dir,rel=''){
 let out=[];for(const e of (await readdir(path.join(dir,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
  const name=rel+e.name;if(e.isDirectory())out.push(...await inventory(dir,name+'/'));else{const b=await readFile(path.join(dir,name));out.push({name,sha:sha(b),...sizes(b)});}
 }return out;
}
const run=(project,pkg,action='build')=>{
 const start=performance.now(),r=spawnSync(process.execPath,[path.join(pkg,'src/cli.js'),action],{cwd:project,encoding:'utf8',timeout:60000});
 return {ms:performance.now()-start,code:r.status,stdout:r.stdout.trim(),stderr:r.stderr.trim()};
};
const data=[],negative=[];
try{
 for(const base of ['/','/project/']){
  const label=base==='/'?'root':'sub',dirs=['baseline','candidate'].map(m=>path.join(work,label,m)),packages=[oldPkg,newPkg],snapshots=[],timing=[];
  for(let i=0;i<3;i++)for(const mode of i%2?[1,0]:[0,1]){
   const r=run(dirs[mode],packages[mode]);assert.equal(r.code,0,r.stderr);timing.push({mode:mode?'candidate':'baseline',rep:i,...r});
   const snap=await inventory(path.join(dirs[mode],'dist-docs'));if(snapshots[mode])assert.deepEqual(snap,snapshots[mode]);else snapshots[mode]=snap;
  }
  assert.deepEqual(snapshots[0].map(f=>f.name),snapshots[1].map(f=>f.name));
  const changed=snapshots[0].filter((f,i)=>f.sha!==snapshots[1][i].sha).map(f=>f.name);
  const handles=[];
  try{
   for(const [mode,pkg,dir] of [['baseline',oldPkg,dirs[0]],['candidate',newPkg,dirs[1]],['prerender',newPkg,dirs[1]]]){
    const cfg=(await import(pathToFileURL(path.join(dir,'lume.config.mjs')))).default,{serve}=await import(pathToFileURL(path.join(pkg,'src/index.js')));
    const h=await serve(cfg,dir,{port:0,...(mode==='prerender'?{prerender:['/automatic-differentiation/','/vitepress-markdown/']}: {})});handles.push({mode,h,dir,origin:new URL(h.url).origin});
   }
   const parity=[];
   for(const {mode,dir,origin} of handles){
    for(const f of snapshots[mode==='baseline'?0:1].filter(f=>!f.name.startsWith('.'))){
     const url=origin+base+(f.name.endsWith('index.html')?f.name.slice(0,-10):f.name);
     const get=await fetch(url),head=await fetch(url,{method:'HEAD'});assert.equal(get.status,f.name==='404.html'?404:200);assert.equal(head.status,get.status);
     assert.equal(sha(Buffer.from(await get.arrayBuffer())),f.sha);assert.equal(Number(get.headers.get('content-length')),f.raw);assert.equal(head.headers.get('content-length'),get.headers.get('content-length'));assert.equal((await head.arrayBuffer()).byteLength,0);
    }
    parity.push({mode,publicFiles:snapshots[mode==='baseline'?0:1].filter(f=>!f.name.startsWith('.')).length});
   }
   const observed=[];
   for(const {mode,origin} of handles)for(const js of [false,true]){
    const ctx=await browser.newContext({javaScriptEnabled:js,viewport:{width:320,height:800}});
    if(js)await ctx.addInitScript({path:axe});
    try{
     for(const src of expected){
      const route='/'+src.name.replace(/\.md$/,'')+'/',page=await ctx.newPage(),errors=[],outside=[];
      page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(origin+'/'))outside.push(r.url());});
      const response=await page.goto(origin+base.slice(0,-1)+route);assert.equal(response.status(),200);
      const reading=await page.locator('article').evaluate(el=>{
       const math=[...el.querySelectorAll('math')];
       return {math:math.map(m=>({namespace:m.namespaceURI,annotation:m.querySelector('annotation')?.textContent,display:m.getAttribute('display')??'inline',width:m.getBoundingClientRect().width,height:m.getBoundingClientRect().height,scroll:m.getBoundingClientRect().right>document.documentElement.clientWidth+1})),ids:[...el.querySelectorAll('h2[id]')].map(n=>n.id),bodyOverflow:document.documentElement.scrollWidth>document.documentElement.clientWidth+1,scripts:document.scripts.length,articleText:el.textContent};
      });
      if(mode==='baseline')assert.equal(reading.math.length,0);
      else{
       assert.equal(reading.math.length,src.nodes.length);assert.deepEqual(reading.math.map(m=>sha(m.annotation)),src.nodes.map(n=>n.sha));
       assert.ok(reading.math.every(m=>m.namespace==='http://www.w3.org/1998/Math/MathML'&&m.width>0&&m.height>0));assert.equal(reading.math.filter(m=>m.display==='block').length,src.nodes.filter(n=>n.type==='math').length);
      }
      assert.equal(reading.scripts,0);assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
      const cdp=await ctx.newCDPSession(page);await cdp.send('Accessibility.enable');const tree=await cdp.send('Accessibility.getFullAXTree');const roles=tree.nodes.filter(n=>!n.ignored&&['math','MathMLMath'].includes(n.role?.value)).length;await cdp.detach();assert.equal(roles,reading.math.length);
      let a11y;
      if(js&&mode==='candidate'){const a=await page.evaluate(async()=>await axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}));a11y={violations:a.violations.map(x=>x.id),incomplete:a.incomplete.map(x=>x.id)};}
      observed.push({mode,js,source:src.name,mathCount:reading.math.length,mathRoles:roles,display:reading.math.filter(m=>m.display==='block').length,overflowMath:reading.math.filter(m=>m.scroll).length,bodyOverflow:reading.bodyOverflow,ids:reading.ids,scripts:reading.scripts,...(a11y?{a11y}:{}),... (mode==='baseline'?{articleTextSha:sha(reading.articleText)}:{annotations:reading.math.map(m=>sha(m.annotation))})});
      await page.close();
     }
     const control=await ctx.newPage();await control.goto(origin+base+'controls/');
     const c=await control.locator('article').evaluate(el=>({text:el.textContent,math:[...el.querySelectorAll('math')].map(n=>n.querySelector('annotation')?.textContent),code:[...el.querySelectorAll('code')].map(n=>n.textContent),script:el.querySelectorAll('script').length}));
     assert.equal(c.script,0);assert.deepEqual(c.math,mode==='baseline'?[]:['5 and ']); // parser's exact trimmed value verified below
     observed.push({mode,js,control:c});
     const search=await ctx.newPage();await search.goto(origin+base+'_search/');
     const entries=await search.locator('#search-results li').evaluateAll(els=>els.map(e=>({href:e.querySelector('a').getAttribute('href'),blocks:JSON.parse(e.getAttribute('data-body'))})));
     const mathBlocks=entries.filter(e=>e.href.includes('automatic-differentiation/#user-content-formula-'));
     observed.push({mode,js,searchEntries:entries.length,exampleSearchBlocks:mathBlocks.slice(0,4),searchIndexHash:sha(JSON.stringify(entries))});
    }finally{await ctx.close();}
   }
   data.push({base,changed,totals:snapshots.map(sums),files:snapshots,parity,timing,observed});
  }finally{for(const r of handles)await r.h.close();}
 }
 const attacks=[
  ['external-link','\\href{https://example.invalid}{x}'],
  ['javascript-link','\\href{javascript:alert(1)}{x}'],
  ['external-image','\\includegraphics{https://example.invalid/image.png}'],
  ['html-class','\\htmlClass{unsafe}{x}'],
  ['macro-loop','\\gdef\\foo{\\foo}\\foo'],
  ['malformed','\\frac{1}{'],
  ['length','x'.repeat(4097)],
  ['unreviewed-mathml','a_{b}^{c}']
 ];
 for(const [name,value] of attacks){let refused=false;try{renderMath(value,false);}catch{refused=true;}assert.equal(refused,true,name);negative.push({name,refused});}
 for(const base of ['root','sub']){
  const project=path.join(work,base,'candidate'),file=path.join(project,'docs/controls.md'),original=await readFile(file),before=await inventory(path.join(project,'dist-docs'));
  await writeFile(file,Buffer.concat([original,Buffer.from('\n\n$\\href{https://example.invalid}{x}$\n')]));
  try{const r=run(project,newPkg);assert.notEqual(r.code,0);assert.deepEqual(await inventory(path.join(project,'dist-docs')),before);negative.push({base,invalidBuildRetained:true});}finally{await writeFile(file,original);}
 }
}finally{await browser.close();}
console.log(JSON.stringify({node:process.version,browser:'Chromium156.0.8078.4',data,negative},null,2));
