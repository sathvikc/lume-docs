// Run against an installed Lume Docs CLI and the pinned original Lume.js build.
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {importWithVersions} from './import-versions.mjs';

const args=process.argv.slice(2);
if(args.length!==3||!process.env.PLAYWRIGHT_CORE||!process.env.CHROMIUM)
    throw Error('Usage: PLAYWRIGHT_CORE=... CHROMIUM=... node verify-versions.mjs <Lume.js checkout> <original build> <packed CLI>');
const [checkout,originalSite,cli]=args.map(p=>path.resolve(p));
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
const tmp=await mkdtemp(path.join(os.tmpdir(),'lume-versions-'));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const git=(...a)=>execFileSync('git',['-C',checkout,...a],{maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']});
try{
    // The reference is the original rendered page, not another copy of the recipe.
    const upstream=await browser.newContext({javaScriptEnabled:false});
    await upstream.route('**/*',route=>route.abort());
    const reference=await upstream.newPage();
    await reference.setContent(await readFile(path.join(originalSite,'versions/index.html'),'utf8'));
    const readRows=page=>page.locator('tbody tr').evaluateAll(rows=>rows.map(row=>{
        const cells=[...row.querySelectorAll('td')];
        return {version:cells[0].textContent.trim(),released:cells[1].textContent.trim(),
            docsLabel:cells[2].textContent.trim(),docs:cells[2].querySelector('a').getAttribute('href'),
            releaseLabel:cells[3].textContent.trim(),release:cells[3].querySelector('a')?.getAttribute('href')??''};
    }));
    const originalRows=await readRows(reference);
    assert.equal(originalRows.length,10);
    await upstream.close();
    for(const base of ['/','/lume-js/']){
        const cwd=path.join(tmp,base==='/'?'root':'subpath'),siteUrl='https://docs.example.invalid'+base;
        const config=await importWithVersions(checkout,originalSite,cwd,base);
        Object.assign(config,{siteUrl,sitemap:true,search:true});
        await writeFile(path.join(cwd,'lume.config.mjs'),'export default '+JSON.stringify(config));
        const original=JSON.parse(await readFile(path.join(cwd,'source-manifest.json'),'utf8'));
        let count=0;
        for(const collection of original.collections)for(const f of collection.files){
            const local=await readFile(path.join(cwd,config.collections.find(c=>c.label===collection.label).source,f.path));
            assert.equal(hash(local),f.sha256);assert.equal(hash(git('show',collection.commit+':'+f.path)),f.sha256);count++;
        }
        assert.equal(count,403);
        const provenance=JSON.parse(await readFile(path.join(cwd,'versions-catalogue.json'),'utf8'));
        for(const source of provenance.sources)assert.equal(hash(git('show',provenance.commit+':'+source.path)),source.sha256);
        assert.equal(hash(await readFile(path.join(cwd,provenance.generatedMarkdown.path))),provenance.generatedMarkdown.sha256);
        for(const command of ['check','build'])execFileSync(process.execPath,[cli,command],{cwd,stdio:'inherit'});
        const out=path.join(cwd,'dist-docs');
        const manifest=JSON.parse(await readFile(path.join(out,'manifest.json'),'utf8'));
        assert.equal(manifest.length,404);
        assert.equal(manifest.filter(p=>p.route==='/versions/').length,1);
        const sitemap=await readFile(path.join(out,'sitemap.xml'),'utf8');
        const urls=[...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
        assert.deepEqual(urls.sort(),[...config.collections.filter(c=>!c.noindex).flatMap(c=>c.navigation?.flatMap(s=>s.pages.map(p=>new URL(p.route.slice(1),siteUrl).href))??[new URL(c.entry.slice(1),siteUrl).href])].sort());
        assert.equal(urls.length,48);
        await assert.rejects(readFile(path.join(out,'versions/_search/index.html')),{code:'ENOENT'});
        const child=spawn(process.execPath,[cli,'preview','4278'],{cwd,stdio:['ignore','pipe','inherit']});
        try{
            await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('exit',reject);});
            const origin='http://127.0.0.1:4278';
            for(const width of [320,1280]){
                const context=await browser.newContext({javaScriptEnabled:false,viewport:{width,height:800}});
                const outside=[];
                await context.route('**/*',route=>{
                    const url=route.request().url();
                    if(url.startsWith(origin+'/'))return route.continue();
                    outside.push(url);return route.abort();
                });
                const page=await context.newPage();
                const response=await page.goto(origin+base+'versions/');
                assert.equal(response.status(),200);
                assert.equal(await page.locator('h1').textContent(),'Documentation versions');
                assert.equal(await page.locator('script').count(),0);
                assert.equal(await page.locator('nav[aria-label="Documentation versions"]').count(),0);
                assert.equal(await page.locator('meta[name="robots"]').count(),0);
                assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'),siteUrl+'versions/');
                const rows=await readRows(page);
                const expected=originalRows.map(r=>({...r,docs:base+r.docs.slice('/lume-js/'.length)}));
                assert.deepEqual(rows,expected);
                assert.equal(await page.locator('thead th').count(),4);
                assert.equal(await page.locator('table').getAttribute('tabindex'),'0');
                await page.keyboard.press('Tab');
                assert.equal(await page.locator(':focus').textContent(),'Skip to content');
                const [viewport,scroll]=await page.locator('html').evaluate(el=>[el.clientWidth,el.scrollWidth]);
                assert.equal(viewport,scroll);
                for(const row of rows){
                    await page.goto(origin+base+'versions/');
                    await page.locator('tbody a').filter({hasText:row.docsLabel}).first().click();
                    assert.equal(page.url(),origin+row.docs);
                    const versionPicker=page.locator('nav[aria-label="Documentation versions"]');
                    assert.equal(await versionPicker.count(),1);
                    assert.equal(await versionPicker.locator('a').count(),10);
                    assert.equal(await versionPicker.getByText('Site pages').count(),0);
                    assert.equal(await page.locator('header a[href="'+base+'versions/"]').count(),1);
                }
                assert.deepEqual(outside,[]);
                await context.close();
            }
        }finally{child.kill();await new Promise(resolve=>child.once('exit',resolve));}
        console.log('PASS versions',base,'403 pinned docs + 1 catalogue; 48 sitemap URLs; exact 10 reference rows, 20 JS-off navigations');
    }
}finally{await browser.close();await rm(tmp,{recursive:true,force:true});}
