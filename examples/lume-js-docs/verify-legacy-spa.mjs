import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {execFileSync,spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import os from 'node:os';
import path from 'node:path';
import {importAll} from './import-all.mjs';

const [checkout,originalSite,cli]=process.argv.slice(2).map(p=>path.resolve(p));
if(!checkout||!originalSite||!cli||!process.env.PLAYWRIGHT_CORE||!process.env.CHROMIUM)throw Error('Usage: PLAYWRIGHT_CORE=<module> CHROMIUM=<binary> node verify-legacy-spa.mjs <checkout> <original-site> <installed-cli>');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const root=await mkdtemp(path.join(os.tmpdir(),'lume-legacy-spa-'));
const origin='http://127.0.0.1:4206';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
    for(const base of ['/','/lume-js/']){
        const dest=path.join(root,base==='/'?'root':'subpath'), publicUrl=route=>origin+base.slice(0,-1)+route;
        const cfg=await importAll(checkout,originalSite,dest,base);
        for(const command of ['check','build'])execFileSync(process.execPath,[cli,command],{cwd:dest,stdio:'inherit'});
        const manifest=JSON.parse(await readFile(path.join(dest,'dist-docs/manifest.json'),'utf8'));
        assert.equal(manifest.length,403);
        assert.equal(Object.keys(cfg.redirects).length,46);
        const child=spawn(process.execPath,[cli,'preview','4206'],{cwd:dest,stdio:['ignore','pipe','inherit']});
        try{
            await new Promise((r,j)=>{child.stdout.once('data',r);child.once('exit',code=>j(Error('Preview exited: '+code)));});
            const ctx=await browser.newContext(), page=await ctx.newPage();
            const errors=[],outside=[];page.on('pageerror',error=>errors.push(String(error)));page.on('request',req=>{if(!req.url().startsWith(origin+'/'))outside.push(req.url());});
            await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
            let redirects=0;
            async function navigate(from,to,fragment){
                try{await page.goto(from);}catch(error){if(!String(error).includes('net::ERR_ABORTED'))throw error;}
                await page.waitForURL(to);await page.waitForLoadState('domcontentloaded');
                assert.equal(page.url(),to);assert.ok(await page.locator('article').count(),to);
                if(fragment)assert.ok(await page.evaluate(id=>document.getElementById(id)!==null,decodeURIComponent(fragment.slice(1))),to);
                redirects++;
            }
            for(const [from,to] of Object.entries(cfg.redirects)){
                const [target,configured]=to.split('#');
                const heading=manifest.find(p=>p.route===target)?.headings[0]?.id;
                const incoming=configured?'#ignored':heading?'#'+encodeURIComponent(heading):'';
                const fragment=configured?'#'+configured:incoming;
                const expected=publicUrl(target+fragment);
                await navigate(publicUrl('/#'+from.slice(0,-1)+incoming),expected,fragment);
                await navigate(publicUrl('/?_r='+encodeURIComponent(from.slice(0,-1))+incoming),expected,fragment);
                if(from.slice(1,-1).split('/').length===2)await navigate(publicUrl(from+'retired-anchor-page/'+incoming),expected,fragment);
            }
            const current=manifest.find(p=>p.route==='/docs/next/');
            const fragment=current.headings[0]?'#'+encodeURIComponent(current.headings[0].id):'';
            await navigate(publicUrl('/#'+current.route+fragment),publicUrl(current.route+fragment),fragment);
            await navigate(publicUrl('/#/docs'),publicUrl('/docs/'),'');
            await navigate(publicUrl('/404.html?_r=/docs/api-state'),publicUrl(cfg.redirects['/docs/api-state/']),'');
            for(const local of ['/#/examples','/#//outside.invalid/','/#/docs/%2fapi-state','/#/docs/%2e%2e/compare','/?_r=https://outside.invalid','/?_r=/docs/api-state&_r=/compare','/unmapped-path/']){
                const url=publicUrl(local);await page.goto(url);assert.equal(page.url(),url);assert.ok(await page.getByRole('link',{name:/documentation/i}).count());
            }
            // A fragment-only navigation from an already loaded fallback is still
            // an old bookmark, even when the browser does not reload the root.
            await page.goto(publicUrl('/'));
            await page.evaluate(()=>location.hash='#/docs/api-state');
            await page.waitForURL(publicUrl(cfg.redirects['/docs/api-state/']));
            assert.ok(await page.locator('article').count());redirects++;
            assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);await ctx.close();
            const off=await browser.newContext({javaScriptEnabled:false}), reader=await off.newPage();
            for(const local of ['/#/docs/api-state','/?_r=/docs/api-state','/docs/api-state/removed/']){
                const url=publicUrl(local);await reader.goto(url);assert.equal(reader.url(),url);
                await reader.getByRole('link',{name:/documentation/i}).click();assert.equal(reader.url(),publicUrl('/docs/'));
            }
            await off.close();
            console.log('PASS legacy SPA',base,redirects,'mapped navigations; 7 rejected and 3 JS-disabled fallbacks; no outside requests');
        }finally{if(child.exitCode===null&&child.signalCode===null){child.kill();await new Promise(r=>child.once('exit',r));}}
    }
}finally{await browser.close();await rm(root,{recursive:true,force:true});}
