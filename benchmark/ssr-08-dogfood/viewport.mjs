// Verify the public default document viewport using installed package and
// actual Chromium for both request modes and mounts, without exposing a new
// generator setting. The standalone renderer's option is tested only directly.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const [work,oldPackage,newPackage,playwright,chrome]=process.argv.slice(2).map(p=>path.resolve(p));
const {renderDocument:old}=await import(pathToFileURL(path.join(oldPackage,'vendor/ssr/src/core/render.js')));
const {renderDocument:next}=await import(pathToFileURL(path.join(newPackage,'vendor/ssr/src/core/render.js')));
const {serve}=await import(pathToFileURL(path.join(newPackage,'src/index.js')));
const {chromium}=await import(pathToFileURL(playwright));
const marker='width=device-width, initial-scale=1.0';
const browser=await chromium.launch({executablePath:chrome,headless:true,chromiumSandbox:true});
const results=[];
try{
 for(const input of [{},{lang:'ar',htmlAttrs:{dir:'rtl'},head:'<title>Test</title>',body:'plain'},{body:Promise.resolve('async')}])assert.equal(await next(input),await old(input));
 const quote='width=device-width, note="a&b"';
 const ctx=await browser.newContext(),p=await ctx.newPage();
 await p.setContent(await next({viewport:quote}));assert.equal(await p.locator('meta[name=viewport]').getAttribute('content'),quote);
 await p.setContent(await next({viewport:false}));assert.equal(await p.locator('meta[name=viewport]').count(),0);await ctx.close();
 for(const name of ['root-own','sub-own','root-locales','sub-locales']){
  const project=path.join(work,name,'ssr'),cfg=(await import(pathToFileURL(path.join(project,'lume.config.mjs')))).default,route=cfg.entry??cfg.collections?.[0].entry??'/';
  const staticBytes=await readFile(path.join(work,name,'ssg/dist-docs',route.slice(1)+'index.html'));
  for(const prerender of [[],[route]]){
   const handle=await serve(cfg,project,{port:0,prerender});
   try{
    for(const javaScriptEnabled of [true,false]){
     const context=await browser.newContext({javaScriptEnabled,viewport:{width:320,height:800}});
     try{
      const page=await context.newPage(),res=await page.goto(handle.url);
      assert.equal(res.status(),200);assert.deepEqual(await res.body(),staticBytes);
      assert.equal(await page.locator('meta[name=viewport]').count(),1);
      assert.equal(await page.locator('meta[name=viewport]').getAttribute('content'),marker);
      results.push({case:name,prerender:prerender.length>0,javaScriptEnabled,bodyExact:true,viewport:marker});
     }finally{await context.close();}
    }
   }finally{await handle.close();}
  }
 }
}finally{await browser.close();}
console.log(JSON.stringify({directDefaultExact:3,directCustomQuote:true,directOmission:true,results},null,2));
