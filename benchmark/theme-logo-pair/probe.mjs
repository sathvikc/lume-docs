// Use separate installed packages, two raster versions of the same logo and
// real Chromium. Screenshots are local, not distributed third-party artwork.
import assert from 'node:assert/strict';
import {mkdir,cp,writeFile,readFile,readdir,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gzipSync,brotliCompressSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {createServer} from 'node:http';
const [oldPkg,newPkg,light,dark,work,pw,chrome]=process.argv.slice(2).map(p=>path.resolve(p));
const {chromium}=await import(pathToFileURL(pw)), browser=await chromium.launch({executablePath:chrome,chromiumSandbox:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const images={light:await readFile(light),dark:await readFile(dark)};
const totals=b=>({raw:b.length,gzip:gzipSync(b).length,brotli:brotliCompressSync(b).length});
const output=[];
async function files(dir,rel=''){let a=[];for(const e of(await readdir(path.join(dir,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const name=rel+e.name;if(e.isDirectory())a.push(...await files(dir,name+'/'));else{const b=await readFile(path.join(dir,name));a.push({name,sha:sha(b),...totals(b)});}}return a;}
async function staticServer(dir,base){
 const out=path.join(dir,'dist-docs'),types={'.html':'text/html','.png':'image/png','.css':'text/css','.js':'text/javascript'};
 const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');if(!u.pathname.startsWith(base))throw Error();const name=u.pathname.slice(base.length);const f=path.join(out,name.endsWith('/')||!name?name+'index.html':name);if(!f.startsWith(out+'/'))throw Error();const b=await readFile(f);res.writeHead(200,{'Content-Type':types[path.extname(f)]??'application/octet-stream','Content-Length':b.length});res.end(req.method==='HEAD'?undefined:b);}catch{res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));return{url:'http://127.0.0.1:'+server.address().port+base,close:()=>new Promise(r=>server.close(r))};
}
try{
 for(const base of ['/','/project/'])for(const dir of ['ltr','rtl']){
  const lang=dir==='rtl'?'ar':'en',brand=dir==='rtl'?'دليل المكتبة':'Package docs',baseKey=base==='/'?'root':'sub';
  for(const variant of ['single','css','picture']){
   const pkg=variant==='picture'?newPkg:oldPkg,{build,serve}=await import(pathToFileURL(path.join(pkg,'src/index.js')));
   const root=path.join(work,baseKey,dir,variant);await mkdir(path.join(root,'docs'),{recursive:true});
   await cp(light,path.join(root,'light.png'));await cp(dark,path.join(root,variant==='css'?'docs/dark.png':'dark.png'));
   await writeFile(path.join(root,'docs/index.md'),'# '+(dir==='rtl'?'مقدمة':'Introduction')+'\n\n[Read](guide.md).');await writeFile(path.join(root,'docs/guide.md'),'# Guide\n\n## Details\n\nReadable documentation.');
   await writeFile(path.join(root,'brand.css'),'@media(prefers-color-scheme:dark){.brand-logo{content:url(../dark.png)}}');
   const theme={brand,logo:variant==='picture'?{light:'light.png',dark:'dark.png'}:'light.png',...(variant==='css'?{css:'brand.css'}:{})},cfg={base,lang,dir,title:'Package docs',theme};
   const t=performance.now();await build(cfg,root);const buildMs=performance.now()-t,manifest=await files(path.join(root,'dist-docs'));
   const modes=variant==='picture'?['static','serve','prerender']:['serve'];
   for(const mode of modes){
    const handle=mode==='static'?await staticServer(root,base):await serve(cfg,root,{port:0,...(mode==='prerender'?{prerender:['/guide/']}: {})});
    try{
     const origin=new URL(handle.url).origin;
     for(const width of [320,1280])for(const colorScheme of ['light','dark'])for(const javaScriptEnabled of [false,true]){
      if(variant!=='picture'&&(width!==320||javaScriptEnabled))continue;
      const context=await browser.newContext({viewport:{width,height:800},colorScheme,javaScriptEnabled});const p=await context.newPage(),pngs=[],errors=[],external=[];
      p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.url().endsWith('.png'))pngs.push(r)});p.on('request',r=>{if(!r.url().startsWith(origin+'/'))external.push(r.url());});
      const url=handle.url+'guide/',response=await p.goto(url);assert.equal(response.status(),200);
      const img=p.locator('img.brand-logo');await img.evaluate(e=>e.decode());
      await p.locator('header>a').waitFor({state:'visible'});
      const actual=await Promise.all(pngs.map(async r=>{const body=await r.body();return{route:new URL(r.url()).pathname,sha:sha(body),bytes:body.length};}));
      assert.equal(actual.length,variant==='css'&&colorScheme==='dark'?2:1);
      const selected=variant==='picture'?colorScheme:'light';assert.ok(actual.some(a=>a.sha===sha(images[selected])));
      if(variant==='css'&&colorScheme==='dark')assert.ok(actual.some(a=>a.sha===sha(images.dark)));
      const expected=manifest.find(f=>f.name==='guide/index.html');assert.equal(sha(await response.body()),expected.sha);
      assert.equal(await p.locator('script').count(),0);assert.equal(await p.locator('html').getAttribute('dir'),dir);
      const link=p.locator('header>a');assert.equal(await link.getAttribute('href'),base);assert.equal(await link.getByRole('img').count(),0);assert.match(await link.ariaSnapshot(),new RegExp(brand));
      await p.keyboard.press('Tab');assert.equal(await p.locator(':focus').getAttribute('class'),'skip');
      await p.keyboard.press('Tab');assert.equal(await p.locator(':focus').getAttribute('href'),base);
      assert.equal(await link.evaluate(e=>getComputedStyle(e).outlineStyle),'solid');
      const geometry=await p.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,logo:document.querySelector('.brand-logo').getBoundingClientRect().width}));assert.equal(geometry.width,width);assert.ok(geometry.logo>0);
      await p.keyboard.press('Enter');await p.waitForURL(handle.url);await p.locator('article').waitFor({state:'visible'});assert.equal(await p.locator('article').count(),1);
      await p.goto(url);await img.evaluate(e=>e.decode());
      const shot=await p.screenshot({path:path.join(root,mode+'-'+width+'-'+colorScheme+'-'+javaScriptEnabled+'.png')});
      if(variant==='picture'){
       assert.equal(await img.evaluate(e=>new URL(e.currentSrc).pathname),actual[0].route);
       await p.emulateMedia({colorScheme:colorScheme==='light'?'dark':'light'});
       const opposite=sha(images[colorScheme==='light'?'dark':'light']);
       const deadline=Date.now()+5000;
       while(!(await img.evaluate(e=>e.currentSrc)).includes(opposite)){
        if(Date.now()>deadline)assert.fail(JSON.stringify(await img.evaluate(e=>({src:e.currentSrc,media:matchMedia('(prefers-color-scheme: dark)').matches}))));
        await new Promise(r=>setTimeout(r,50));
       }
       await img.evaluate(e=>e.decode());
      }
      assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
      output.push({base,dir,variant,mode,width,colorScheme,javaScriptEnabled,buildMs,assets:actual,html:expected,geometry,shot:sha(shot),scriptCount:0,brandName:brand,keyboard:true});
      await context.close();
     }
    }finally{await handle.close();}
   }
  }
 }
}finally{await browser.close();}
// At the same viewport, theme and URL mounting, the existing CSS
// workaround and native picture paint exactly the same visible page.
for(const row of output.filter(r=>r.variant==='css')){
 const native=output.find(r=>r.variant==='picture'&&r.mode===row.mode&&r.base===row.base&&r.dir===row.dir&&r.width===row.width&&r.colorScheme===row.colorScheme&&r.javaScriptEnabled===row.javaScriptEnabled);
 assert.equal(native.shot,row.shot);
}
console.log(JSON.stringify({browser:browser.version(),images:Object.fromEntries(Object.entries(images).map(([k,b])=>[k,{sha:sha(b),...totals(b)}])),rows:output},null,2));
