// Existing trusted executable configuration, not a new Markdown or SSR JSX
// surface. A browser-native custom element can already use this spelling.
import assert from'node:assert/strict';import{mkdir,writeFile,readFile}from'node:fs/promises';import{pathToFileURL}from'node:url';import path from'node:path';
const [work,oldPkg,newPkg,pw,chrome]=process.argv.slice(2).map(p=>path.resolve(p)),{chromium}=await import(pathToFileURL(pw)),browser=await chromium.launch({executablePath:chrome,headless:true,chromiumSandbox:true});
const runtime=await readFile(path.join(oldPkg,'vendor/lume-js/lume.global.js'),'utf8'),name='counter-demo_v1';
const demo={title:'Reviewed custom counter',markup:'<counter-demo_v1><h1>Counter</h1><output id="value" data-bind="count" aria-live="polite">0</output><button id="up" data-onclick="increment" type="button">Add one</button></counter-demo_v1>',stylesheet:'counter-demo_v1{display:block}button:focus-visible{outline:2px solid currentColor}',script:runtime+'\nconst store=Lume.state({count:0,increment(){store.count++;}});customElements.define("counter-demo_v1",class extends HTMLElement{connectedCallback(){Lume.bindDom(this,store,{handlers:[Lume.on("click")]});}});'};
const rows=[];
try{
 for(const base of ['/','/project/']){
  const pair=[];
  for(const [mode,pkg] of [['baseline',oldPkg],['closure',newPkg]]){
   const project=path.join(work,base==='/'?'root':'sub',mode);await mkdir(path.join(project,'docs'),{recursive:true});
   await writeFile(path.join(project,'docs/index.md'),'# Home\n\n[Demo](demo.md)\n\n<counter-demo_v1>untrusted Markdown</counter-demo_v1>\n');
   await writeFile(path.join(project,'docs/demo.md'),'# Reviewed demo\n\nA trusted, isolated author example.\n');
   const config={base,navigation:[{title:'Docs',pages:[{file:'index.md'},{file:'demo.md',trustedDemo:demo}]}]};
   const {build,serve}=await import(pathToFileURL(path.join(pkg,'src/index.js')));await build(config,project);
   const bytes=await readFile(path.join(project,'dist-docs/demo/index.html')),handle=await serve(config,project,{port:0,prerender:['/demo/']});
   pair.push(bytes);
   try{
    const origin=new URL(handle.url).origin;
    for(const javaScriptEnabled of [false,true]){
     const ctx=await browser.newContext({javaScriptEnabled}),page=await ctx.newPage(),outside=[],errors=[];
     page.on('request',r=>{if(!r.url().startsWith(origin+'/')&&!r.url().startsWith('about:'))outside.push(r.url());});page.on('pageerror',e=>errors.push(e.message));
     await page.goto(handle.url);assert.equal(await page.locator('article '+name).count(),0);
     const res=await page.goto(origin+base+'demo/');assert.deepEqual(await res.body(),bytes);
     const frame=page.frameLocator('iframe');assert.equal(await frame.locator(name).count(),1);assert.equal(await frame.locator('#value').textContent(),'0');
     if(javaScriptEnabled){await frame.locator('#up').press('Enter');assert.equal(await frame.locator('#value').textContent(),'1');const child=page.frames().find(f=>f!==page.mainFrame());assert.equal(await child.evaluate(n=>!!customElements.get(n),name),true);assert.equal(await child.evaluate(async url=>{try{await fetch(url);return false;}catch{return true;}},origin+base+'blocked'),true);}
     assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);rows.push({base,mode,javaScriptEnabled,rawMarkdownElementCount:0,sandboxElement:true,incremented:javaScriptEnabled,bodyExact:true});await ctx.close();
    }
   }finally{await handle.close();}
  }
  assert.deepEqual(pair[0],pair[1]);
 }
}finally{await browser.close();}
console.log(JSON.stringify(rows,null,2));
