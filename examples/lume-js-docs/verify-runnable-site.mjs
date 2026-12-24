import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {readFile,writeFile,mkdtemp,rm,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import os from 'node:os';
import {revision} from './prove-runnable.mjs';
import {importWithLanding} from './import-landing.mjs';
import {importWithRunnable} from './import-runnable.mjs';

if(process.argv.length!==5||!process.env.PLAYWRIGHT_CORE||!process.env.CHROMIUM)
    throw Error('Usage: PLAYWRIGHT_CORE=... CHROMIUM=... node verify-runnable-site.mjs <pinned checkout> <original build> <packed CLI>');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const tmp=await mkdtemp(path.join(os.tmpdir(),'lume-demo-proof-'));
const [checkout,originalSite,cli]=process.argv.slice(2).map(p=>path.resolve(p));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
    for(const base of ['/','/lume-js/']){
        const cwd=path.join(tmp,base==='/'?'root':'subpath'), baseline=cwd+'-baseline';
        const siteUrl='https://docs.example.invalid'+base;
        const cfg=await importWithRunnable(checkout,originalSite,cwd,base);
        const ordinary=await importWithLanding(checkout,originalSite,baseline,base);
        for(const [dir,config] of [[cwd,cfg],[baseline,ordinary]]){
            Object.assign(config,{siteUrl,sitemap:true,search:true});
            await writeFile(path.join(dir,'lume.config.mjs'),'export default '+JSON.stringify(config));
            for(const command of ['check','build'])execFileSync(process.execPath,[cli,command],{cwd:dir,stdio:'inherit'});
        }
        const output=path.join(cwd,'dist-docs'),prior=path.join(baseline,'dist-docs');
        const manifest=JSON.parse(await readFile(path.join(output,'manifest.json'),'utf8'));
        const previous=JSON.parse(await readFile(path.join(prior,'manifest.json'),'utf8'));
        assert.equal(previous.length,408);assert.equal(manifest.length,410);
        assert.deepEqual(manifest.filter(p=>!['/examples/tic-tac-toe/','/examples/template-list/'].includes(p.route)),previous);
        for(const p of previous.filter(p=>!['/','/examples/'].includes(p.route))){
            const relative=p.route.slice(1)+'index.html';
            assert.deepEqual(await readFile(path.join(output,relative)),await readFile(path.join(prior,relative)),relative);
        }
        const provenance=JSON.parse(await readFile(path.join(cwd,'runnable-source.json'),'utf8'));
        assert.equal(provenance.revision,revision);
        const docs=JSON.parse(await readFile(path.join(cwd,'source-manifest.json'),'utf8'));let docsCount=0;
        const git=(ref,file)=>execFileSync('git',['-C',checkout,'show',ref+':'+file],{maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']});
        for(const collection of docs.collections)for(const f of collection.files){
            const local=path.join(cfg.collections.find(c=>c.label===collection.label).source,f.path);
            assert.equal(hash(await readFile(path.join(cwd,local))),f.sha256);
            assert.equal(hash(git(collection.commit,f.path)),f.sha256);docsCount++;
        }
        assert.equal(docsCount,403);
        for(const demo of provenance.demos){
            const page=cfg.collections.find(c=>c.label==='Examples').navigation[0].pages.find(p=>p.route===demo.route);
            assert.equal(hash(page.trustedDemo.script),demo.scriptSha256);
            assert.equal(hash(await readFile(path.join(cwd,'content/examples',page.file))),demo.sourcePageSha256);
            for(const input of demo.inputs)assert.equal(hash(git(revision,input.path)),input.sha256);
        }
        const landing=JSON.parse(await readFile(path.join(cwd,'landing-source.json'),'utf8'));
        assert.equal(landing.downloads.length,23);
        for(const f of landing.pages)assert.equal(hash(await readFile(path.join(cwd,f.path))),f.sha256);
        assert.equal(hash(await readFile(path.join(baseline,'content/examples/index.md'))),provenance.originalCatalogueSha256);
        for(const f of landing.downloads){
            assert.equal(hash(await readFile(path.join(output,f.route))),f.sha256);
            assert.equal(hash(await readFile(path.join(prior,f.route))),f.sha256);
        }
        for(const row of landing.rows.filter(r=>!provenance.demos.some(d=>d.slug===r.slug)))
            await assert.rejects(access(path.join(output,'examples',row.slug,'index.html')),e=>e.code==='ENOENT');
        const xml=await readFile(path.join(output,'sitemap.xml'),'utf8');
        assert.equal([...xml.matchAll(/<loc>/g)].length,54);
        const server=spawn(process.execPath,[cli,'preview','4287'],{cwd,stdio:['ignore','pipe','inherit']});
        const origin='http://127.0.0.1:4287';
        const allowed=new Set(['','examples/','examples/tic-tac-toe/','examples/template-list/','_lume/site.css'].map(p=>base+p));
        for(const f of landing.downloads)allowed.add(base+f.route.slice(1));
        try{
            await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('exit',reject);});
            for(const width of [320,1280]){
                const ctx=await browser.newContext({viewport:{width,height:900}});
                const unexpected=[];
                await ctx.route('**/*',route=>{
                    const url=route.request().url();
                    // Browsers may make an implicit favicon request; no icon
                    // asset is shipped. Never permit a request outside loopback.
                    if(url===origin+'/favicon.ico')return route.abort();
                    if(!url.startsWith(origin+'/')||!allowed.has(new URL(url).pathname)){
                        unexpected.push(url);return route.abort();
                    }
                    return route.continue();
                });
                try{
                    const page=await ctx.newPage();
                    const errors=[];page.on('pageerror',e=>errors.push(e.message));
                    await page.goto(origin+base+'examples/');
                    await page.getByRole('link',{name:'Run pinned demo: Tic-tac-toe',exact:true}).click();
                    await page.goto(origin+base+'#/examples/tic-tac-toe');
                    await page.waitForURL(origin+base+'examples/tic-tac-toe/');
                    const iframe=page.locator('iframe');
                    assert.equal(await iframe.getAttribute('sandbox'),'allow-scripts');
                    assert.equal(await iframe.getAttribute('title'),'Tic-tac-toe interactive example');
                    assert.equal(await page.locator('script').count(),0);
                    const game=page.frameLocator('iframe');
                    await game.getByRole('button',{name:'Cell 1',exact:true}).waitFor();
                    for(const n of [1,4,2,5,3])await game.getByRole('button',{name:'Cell '+n,exact:true}).click();
                    assert.equal(await game.locator('#status').textContent(),'Winner: X');
                    await game.getByRole('button',{name:'Game start'}).click();
                    assert.equal(await game.locator('#status').textContent(),'Next player: X');
                    await game.getByRole('button',{name:'New Game'}).click();
                    assert.equal(await game.locator('#history-list button').count(),1);
                    const child=page.frames().find(f=>f.url()==='about:srcdoc');
                    assert.ok(child);
                    // Browser probes are not embedded in production demos.
                    const isolation=await child.evaluate(async()=>{
                        const denied=fn=>{try{fn();return false}catch(e){return e.name==='SecurityError'}};
                        const parentDenied=denied(()=>parent.document.body);
                        const storageDenied=denied(()=>localStorage.getItem('proof'));
                        const networkDenied=await fetch('/proof-network-probe').then(()=>false,()=>true);
                        const s=document.createElement('script');s.textContent='window.extraScriptRan=true';document.body.append(s);
                        const popupDenied=window.open('about:blank')===null;
                        return {parentDenied,storageDenied,networkDenied,extraScriptRan:!!window.extraScriptRan,popupDenied,origin:self.origin};
                    });
                    assert.deepEqual(isolation,{parentDenied:true,storageDenied:true,networkDenied:true,extraScriptRan:false,popupDenied:true,origin:'null'});
                    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
                    assert.ok(await child.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
                    await page.getByRole('link',{name:'Return to example catalogue'}).click();
                    await page.getByRole('link',{name:'Run pinned demo: Lists from a template',exact:true}).click();
                    const list=page.frameLocator('iframe');
                    await list.getByRole('button',{name:'Ada',exact:true}).waitFor();
                    assert.equal(await list.locator('#people li').count(),3);
                    await list.getByPlaceholder('Marie').fill('Fictional Example');
                    await list.getByPlaceholder('Paris').fill('Example City');
                    await list.getByRole('button',{name:'Add',exact:true}).click();
                    await list.getByRole('button',{name:'Fictional Example',exact:true}).click();
                    assert.equal(await list.getByRole('button',{name:'Fictional Example',exact:true}).getAttribute('aria-pressed'),'true');
                    await list.getByRole('button',{name:'Remove Fictional Example'}).click();
                    assert.equal(await list.locator('#people li').count(),3);
                    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
                    assert.equal(errors.length,0);
                    assert.deepEqual(unexpected,[]);
                    console.log(base,width,'both interactive demos, opaque origin, storage/fetch/script/popup restrictions');
                }finally{await ctx.close();}

                const outsideNoJs=[];
                const nojs=await browser.newContext({javaScriptEnabled:false,viewport:{width,height:900},acceptDownloads:true});
                await nojs.route('**/*',route=>{const url=route.request().url();if(url.startsWith(origin+'/'))return route.continue();outsideNoJs.push(url);return route.abort();});
                try{
                    const page=await nojs.newPage();
                    await page.goto(origin+base+'examples/');
                    await page.getByRole('link',{name:'Run pinned demo: Tic-tac-toe',exact:true}).click();
                    assert.equal(await page.getByText('If JavaScript is disabled',{exact:false}).isVisible(),true);
                    assert.ok((await page.getByRole('link',{name:'Download HTML'}).getAttribute('href')).includes('/source.txt'));
                    assert.equal(await page.frameLocator('iframe').locator('#board button').count(),0);
                    const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'Download HTML',exact:true}).click()]);
                    assert.equal(download.suggestedFilename(),'index.html');
                    await page.getByRole('link',{name:'Return to example catalogue'}).click();
                    await page.getByRole('link',{name:'Run pinned demo: Lists from a template',exact:true}).click();
                    assert.equal(await page.getByText('If JavaScript is disabled',{exact:false}).isVisible(),true);
                assert.deepEqual(outsideNoJs,[]);
                }finally{await nojs.close();}
            }
        }finally{server.kill();await new Promise(resolve=>server.once('exit',resolve));}
    }
    console.log('Verified 410 pages against 408-page baseline, 23 exact downloads, 54 sitemap routes; two real demos at both mounts and viewports, JS-off fallback and no external requests.');
}finally{await browser.close();await rm(tmp,{recursive:true,force:true});}
