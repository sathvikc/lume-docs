import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {execFileSync,spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import os from 'node:os';
import {importExamples,demos} from './import-examples.mjs';

const [checkout,cli]=process.argv.slice(2).map(p=>path.resolve(p));
if(!checkout||!cli||!process.env.PLAYWRIGHT_CORE||!process.env.CHROMIUM)throw Error('Usage: PLAYWRIGHT_CORE=<module> CHROMIUM=<binary> node verify-examples.mjs <Lume.js checkout> <installed CLI>');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const root=await mkdtemp(path.join(os.tmpdir(),'lume-examples-'));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
const origin='http://127.0.0.1:4219', digest=bytes=>createHash('sha256').update(bytes).digest('hex');
try{
    for(const base of ['/','/project/']){
        const cwd=path.join(root,base==='/'?'root':'subpath');
        await importExamples(checkout,cwd,base);
        for(const command of ['check','build']){
            const result=execFileSync(process.execPath,[cli,command],{cwd,encoding:'utf8'});
            assert.match(result,/12 pages, 23 assets/);
        }
        const manifest=JSON.parse(await readFile(path.join(cwd,'source-manifest.json'),'utf8'));
        assert.equal(manifest.files.length,23);
        const child=spawn(process.execPath,[cli,'preview','4219'],{cwd,stdio:['ignore','pipe','pipe']});
        try{
            for(let i=0;i<100;i++){
                if(await fetch(origin+base+'examples/').then(r=>r.ok).catch(()=>false))break;
                await new Promise(r=>setTimeout(r,100));
            }
            for(const f of manifest.files){
                const url=origin+base+'examples/_downloads/source/'+f.path+'/source.txt', response=await fetch(url);
                assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'text/plain');
                assert.equal(response.headers.get('x-content-type-options'),'nosniff');
                assert.equal(digest(Buffer.from(await response.arrayBuffer())),f.sha256);
                assert.equal((await fetch(url.slice(0,-'/source.txt'.length))).status,404);
            }
            for(const width of [320,1280])for(const javaScriptEnabled of [false,true]){
                const context=await browser.newContext({viewport:{width,height:800},javaScriptEnabled,acceptDownloads:true});
                const page=await context.newPage();
                const remote=[];
                await page.route('**/*',r=>{if(r.request().url().startsWith(origin))return r.continue();remote.push(r.request().url());return r.abort();});
                await page.goto(origin+base+'examples/');
                await page.keyboard.press('Tab');
                assert.equal(await page.locator(':focus').textContent(),'Skip to content');
                for(const [slug,title] of demos){
                    await page.goto(origin+base+'examples/');
                    await page.getByRole('article').getByRole('link',{name:title,exact:true}).click();
                    assert.equal(await page.locator('h1').textContent(),title);
                    assert.ok(page.url().endsWith('/examples/'+slug+'/'));
                    assert.equal(await page.locator('iframe, script').count(),0);
                    assert.equal(await page.getByRole('link',{name:'Run the original demo (current site)'}).getAttribute('href'),'https://sathvikc.github.io/lume-js/examples/'+slug+'/');
                    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
                }
                await page.goto(origin+base+'examples/todo/');
                const link=page.getByRole('link',{name:'Download HTML'});
                await link.focus();assert.equal(await page.locator(':focus').textContent(),'Download HTML');
                const pending=page.waitForEvent('download');await page.keyboard.press('Enter');
                const download=await pending;assert.equal(download.suggestedFilename(),'index.html');
                assert.equal(digest(await readFile(await download.path())),manifest.files.find(f=>f.path==='examples/todo/index.html').sha256);
                await page.getByRole('link',{name:'Search',exact:true}).click();
                assert.ok(await page.getByRole('link',{name:'Todo list',exact:true}).count());
                assert.equal(remote.length,0);
                await context.close();
            }
        }finally{if(child.exitCode===null&&child.signalCode===null){child.kill();await new Promise(r=>child.once('exit',r));}}
    }
    // A non-Lume cookbook is a normal Markdown page and a Python text file;
    // neither generator-specific markup nor browser-side code is necessary.
    const cookbook=path.join(root,'cookbook');await mkdir(path.join(cookbook,'docs'),{recursive:true});await mkdir(path.join(cookbook,'recipes'));
    await writeFile(path.join(cookbook,'recipes','parse.py'),'import json\nprint(json.loads("{}"))\n');
    await writeFile(path.join(cookbook,'docs','index.md'),'# JSON cookbook\n\n[Download Python](/_downloads/recipes/parse.py/source.txt)\n');
    await writeFile(path.join(cookbook,'lume.config.mjs'),"export default {downloads:['recipes/parse.py']};");
    execFileSync(process.execPath,[cli,'build'],{cwd:cookbook});
    assert.equal(await readFile(path.join(cookbook,'dist-docs/_downloads/recipes/parse.py/source.txt'),'utf8'),'import json\nprint(json.loads("{}"))\n');
    console.log('11 pinned examples, 23 exact downloads, both mount paths, 88 demo navigations across desktop/mobile JS-on/off, keyboard downloads, search and independent Python cookbook passed.');
}finally{await browser.close();await rm(root,{recursive:true,force:true});}
