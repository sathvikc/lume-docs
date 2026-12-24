// Verify the opt-in local index against the exact full versioned corpus.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {execFileSync,spawn} from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {importAll} from './import-all.mjs';
const [checkout,originalSite,cli]=process.argv.slice(2).map(p=>path.resolve(p));
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const axe=process.env.AXE?await readFile(process.env.AXE,'utf8'):null;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
const tmp=await mkdtemp(path.join(os.tmpdir(),'lume-search-'));
const origin='http://127.0.0.1:4210';
try{
 for(const base of ['/','/lume-js/']){
    const cwd=path.join(tmp,base==='/'?'root':'subpath');
    const cfg=await importAll(checkout,originalSite,cwd,base);cfg.search=true;
    await writeFile(path.join(cwd,'lume.config.mjs'),'export default '+JSON.stringify(cfg));
    const start=performance.now();execFileSync(process.execPath,[cli,'build'],{cwd,stdio:'inherit'});const buildMs=performance.now()-start;
    const out=path.join(cwd,'dist-docs'),manifest=JSON.parse(await readFile(path.join(out,'manifest.json'),'utf8'));
    const child=spawn(process.execPath,[cli,'preview','4210'],{cwd,stdio:['ignore','pipe','inherit']});
    try{
      await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('exit',reject);});
      const page=await browser.newPage({viewport:{width:320,height:800}});
      const errors=[];page.on('pageerror',e=>errors.push(e.message));
      let bytes=0, max=0, entries=0, timings=[];
      const targetByRoute=new Map(manifest.map(m=>[m.route,m]));
      for(const collection of cfg.collections){
        const route=base.slice(0,-1)+collection.entry+'_search/';
        const html=await readFile(path.join(out,collection.entry,'_search/index.html'));
        bytes+=html.length;max=Math.max(max,html.length);
        const targets=manifest.filter(m=>m.collection===collection.label);
        await page.goto(origin+base.slice(0,-1)+collection.entry);
        await page.getByRole('banner').getByRole('link',{name:'Search',exact:true}).click();assert.equal(new URL(page.url()).pathname,route);
        await page.locator('#search-query').waitFor();
        const links=await page.locator('#search-results a').evaluateAll(nodes=>nodes.map(a=>[a.pathname,a.hash]));
        entries+=links.length;
        assert.equal(links.length,targets.length+targets.reduce((s,m)=>s+m.headings.filter(h=>h.id&&h.text.trim()).length,0));
        for(const [p,h] of links){const m=targetByRoute.get(p.slice(base.length-1));assert.equal(m?.collection,collection.label);if(h)assert.ok(m.headings.some(v=>v.id===decodeURIComponent(h.slice(1))));}
        const first=await page.locator('#search-results a').first().textContent();
        const measured=await page.evaluate(first=>{const input=document.getElementById('search-query');input.value=first;const start=performance.now();input.dispatchEvent(new Event('input'));return performance.now()-start;},first);
        timings.push(measured);assert.ok(await page.locator('#search-results li:visible').count()>0);
        await page.locator('#search-query').fill('no-such-heading-812734698');assert.equal(await page.locator('#search-results li:visible').count(),0);
        await page.getByRole('button',{name:'Clear'}).click();assert.equal(await page.locator('#search-results li:visible').count(),links.length);
        assert.equal(await page.locator('#search-query').evaluate(e=>e===document.activeElement),true);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      }
      for(const width of [320,1280])for(const colorScheme of ['light','dark']){
        await page.setViewportSize({width,height:800});await page.emulateMedia({colorScheme});
        await page.reload();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
        if(axe){await page.evaluate(axe);const violations=await page.evaluate(async()=> (await window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>v.id));assert.deepEqual(violations,[]);}
      }
      assert.deepEqual(errors,[]);await page.close();
      const nojs=await browser.newPage({javaScriptEnabled:false});await nojs.goto(origin+base.slice(0,-1)+cfg.collections[0].entry+'_search/');assert.equal(await nojs.locator('#search-controls').isVisible(),false);assert.ok(await nojs.locator('#search-results a').count()>0);
      await nojs.locator('#search-results a').first().click();assert.ok(await nojs.locator('article').isVisible());await nojs.close();
      const scriptBytes=(await readFile(path.join(out,'_lume/search.js'))).length;
      console.log(JSON.stringify({base,pages:manifest.length,collections:cfg.collections.length,entries,bytes,max,scriptBytes,buildMs,queryMs:timings}));
    }finally{child.kill();await new Promise(r=>child.once('exit',r));}
 }
}finally{await browser.close();await rm(tmp,{recursive:true,force:true});}
