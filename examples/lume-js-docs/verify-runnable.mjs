import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import os from 'node:os';
import {proveRunnable,revision} from './prove-runnable.mjs';

if(!process.argv[2]||!process.env.PLAYWRIGHT_CORE||!process.env.CHROMIUM)
    throw Error('Usage: PLAYWRIGHT_CORE=... CHROMIUM=... node verify-runnable.mjs <pinned checkout>');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const tmp=await mkdtemp(path.join(os.tmpdir(),'lume-demo-proof-'));
const output=path.join(tmp,'proof'),repeat=path.join(tmp,'repeat');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
    await proveRunnable(process.argv[2],output);
    await proveRunnable(process.argv[2],repeat);
    await assert.rejects(proveRunnable(process.argv[2],output),e=>e.code==='EEXIST');
    const provenance=JSON.parse(await readFile(path.join(output,'demo-proof.json'),'utf8'));
    assert.equal(provenance.revision,revision);
    for(const file of ['demo-proof.json','examples/index.html','examples/tic-tac-toe/index.html','examples/template-list/index.html']){
        const content=await readFile(path.join(output,file));
        assert.deepEqual(content,await readFile(path.join(repeat,file)));
    }
    for(const demo of provenance.demos){
        const page=await readFile(path.join(output,'examples',demo.slug,'index.html'));
        assert.equal(createHash('sha256').update(page).digest('hex'),demo.wrapperSha256);
    }

    for(const base of ['/','/lume-js/']){
        const requests=[];
        const allowed=new Set(['examples/','examples/tic-tac-toe/','examples/template-list/'].map(p=>base+p));
        const server=createServer(async(req,res)=>{
            requests.push(req.url);
            if(!allowed.has(req.url)){res.writeHead(404);res.end('No such proof resource');return;}
            const relative=req.url.slice(base.length)+'index.html';
            res.setHeader('Content-Type','text/html; charset=utf-8');
            res.end(await readFile(path.join(output,relative)));
        });
        await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
        const origin='http://127.0.0.1:'+server.address().port;
        try{
            for(const width of [320,1280]){
                const ctx=await browser.newContext({viewport:{width,height:900}});
                const unexpected=[];
                await ctx.route('**/*',route=>{
                    const url=route.request().url();
                    // Browsers may make an implicit favicon request; no icon
                    // asset is shipped. Never permit a request outside loopback.
                    if(url===origin+'/favicon.ico')return route.abort();
                    if(!url.startsWith(origin)||!allowed.has(new URL(url).pathname)){
                        unexpected.push(url);return route.abort();
                    }
                    return route.continue();
                });
                try{
                    const page=await ctx.newPage();
                    const errors=[];page.on('pageerror',e=>errors.push(e.message));
                    await page.goto(origin+base+'examples/');
                    await page.getByRole('link',{name:'Tic-tac-toe'}).click();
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
                    await page.getByRole('link',{name:'All proof demos'}).click();
                    await page.getByRole('link',{name:'Lists from a template'}).click();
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

                const nojs=await browser.newContext({javaScriptEnabled:false,viewport:{width,height:900}});
                await nojs.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());
                try{
                    const page=await nojs.newPage();
                    await page.goto(origin+base+'examples/');
                    await page.getByRole('link',{name:'Tic-tac-toe'}).click();
                    assert.equal(await page.getByText('If JavaScript is disabled',{exact:false}).isVisible(),true);
                    assert.ok((await page.getByRole('link',{name:'Pinned HTML source'}).getAttribute('href')).includes(revision));
                    assert.equal(await page.frameLocator('iframe').locator('#board button').count(),0);
                    await page.getByRole('link',{name:'All proof demos'}).click();
                    await page.getByRole('link',{name:'Lists from a template'}).click();
                    assert.equal(await page.getByText('If JavaScript is disabled',{exact:false}).isVisible(),true);
                }finally{await nojs.close();}
            }
            assert.ok(requests.every(url=>allowed.has(url)||url==='/favicon.ico'),requests.join(', '));
        }finally{await new Promise(resolve=>server.close(resolve));}
    }
    console.log('Verified deterministic output, two real demos at both mounts and viewports, JS-off fallback and no external requests.');
}finally{await browser.close();await rm(tmp,{recursive:true,force:true});}
