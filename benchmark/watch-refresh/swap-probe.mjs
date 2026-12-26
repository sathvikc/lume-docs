// Real installed preview/browser. Hold a successful HEAD response until
// the actual next build's directory rename gap, not a mocked missing URL.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {mkdir,mkdtemp,writeFile,readFile,rm,lstat} from 'node:fs/promises';
import {pathToFileURL,fileURLToPath} from 'node:url';
import path from 'node:path';
import os from 'node:os';

const [cliArg,mode]=process.argv.slice(2);
if(!cliArg||!['control','candidate'].includes(mode)||!process.env.PLAYWRIGHT_CORE||!process.env.CHROMIUM)
    throw Error('Usage: PLAYWRIGHT_CORE=<path> CHROMIUM=<path> node swap-probe.mjs <installed CLI> control|candidate');
const cli=path.resolve(cliArg),preload=fileURLToPath(new URL('./swap-delay.cjs',import.meta.url));
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const root=await mkdtemp(path.join(os.tmpdir(),'lume-real-swap-'));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label,timeout=15000){
    const end=Date.now()+timeout;
    while(Date.now()<end){if(await fn())return;await sleep(25);}
    throw Error('Timed out: '+label);
}
const exists=async file=>{try{await lstat(file);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}};
async function open(dir,args,env={}){
    const child=spawn(process.execPath,[cli,...args],{cwd:dir,env:{...process.env,...env},stdio:['ignore','pipe','pipe']});
    let logs='';child.stdout.on('data',d=>logs+=d);child.stderr.on('data',d=>logs+=d);
    return {child,logs:()=>logs,close:async()=>{if(child.exitCode===null&&child.signalCode===null){child.kill();await once(child,'exit');}}};
}
const count=server=>server.logs().match(/Preview rebuilt/g)?.length??0;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
    for(const base of mode==='control'?['/']:['/','/pkg/'])for(const kind of ['watch','external']){
        const dir=path.join(root,(base==='/'?'root':'subpath')+'-'+kind);
        await mkdir(path.join(dir,'docs'),{recursive:true});
        const source=path.join(dir,'docs/index.md'),topic=path.join(dir,'docs/topic.md'),output=path.join(dir,'dist-docs');
        await writeFile(source,'# Initial edit');await writeFile(topic,'# Topic');
        await writeFile(path.join(dir,'lume.config.mjs'),'export default '+JSON.stringify({base}));
        const gap=path.join(dir,'.gap'),locked=path.join(dir,'.locked');
        const reservation=createServer();reservation.listen(0,'127.0.0.1');await once(reservation,'listening');
        const port=reservation.address().port;await new Promise(r=>reservation.close(r));
        const origin='http://127.0.0.1:'+port,url=origin+base;
        const server=await open(dir,['preview',String(port),'--watch'],kind==='watch'?{NODE_OPTIONS:'--require='+preload,LUME_TEST_SWAP:'2',LUME_TEST_GAP_SIGNAL:gap}:{});
        let external;
        const ctx=await browser.newContext(),page=await ctx.newPage();
        const errors=[],outside=[];page.on('pageerror',e=>errors.push(String(e)));
        let initial,held=false,released=false,getDuringGap=false;
        let release;const gate=new Promise(r=>release=r);
        let heads=0;
        await ctx.route('**/*',async route=>{
            const req=route.request();
            if(!req.url().startsWith(origin+'/')){outside.push(req.url());return route.abort();}
            if(req.method()==='HEAD'&&req.url()===url&&!held&&initial){
                const response=await route.fetch();
                if(response.headers()['x-lume-preview-revision']!==initial){
                    assert.equal(response.status(),200);held=true;await gate;released=true;return route.fulfill({response});
                }
                return route.fulfill({response});
            }
            if(req.method()==='HEAD')heads++;
            if(req.method()==='GET'&&req.url()===url&&released&&await exists(gap)&&!await exists(output))getDuringGap=true;
            return route.continue();
        });
        try{
            await until(()=>server.logs().includes('Preview: '+origin),'preview startup');
            const response=await page.goto(url);initial=response.headers()['x-lume-preview-revision'];assert.ok(initial);
            await writeFile(source,'# First edit');
            await until(()=>held,'new HEAD response held');
            assert.equal(await page.getByRole('heading',{name:'Initial edit'}).count(),1);
            if(kind==='watch')await writeFile(source,'# Second edit');
            else{
                external=await open(dir,['build'],{NODE_OPTIONS:'--require='+preload,LUME_TEST_SWAP:'1',LUME_TEST_GAP_SIGNAL:gap,LUME_TEST_LOCK_SIGNAL:locked});
                await until(()=>exists(locked),'external build lock');
                await writeFile(source,'# Second edit');
            }
            await until(()=>exists(gap),'actual second output rename gap');
            assert.equal(await exists(output),false);
            const start=performance.now();release();
            await until(()=>getDuringGap,'browser GET inside real rename gap',1600);
            if(external){if(external.child.exitCode===null)await once(external.child,'exit');assert.equal(external.child.exitCode,0,external.logs());}
            else await until(()=>count(server)>=3,'second watched build');
            await until(async()=>await exists(output)&&/Second edit/.test(await readFile(path.join(output,'index.html'),'utf8')),'committed second output');
            if(mode==='control'){
                await sleep(1200);
                assert.equal(await page.getByRole('heading',{name:'Page not found'}).count(),1);
                assert.equal(await page.locator('script[data-lume-preview-refresh]').count(),0);
                await page.reload();assert.equal(await page.getByRole('heading',{name:'Second edit'}).count(),1);
                console.log(JSON.stringify({base,kind,getDuringGap,controlStranded:true,manualRecovered:true}));continue;
            }
            await page.getByRole('heading',{name:'Second edit'}).waitFor({timeout:5000});
            const visible=Math.round(performance.now()-start);
            assert.equal(await page.locator('script[data-lume-preview-refresh]').count(),1);
            if(kind==='external')await until(()=>count(server)>=3,'watch retry after external build');
            await sleep(1300);assert.equal(await page.getByRole('heading',{name:'Second edit'}).count(),1);
            const navigation=await page.evaluate(()=>performance.timeOrigin);
            await writeFile(source,'# Invalid source\n\n[missing](missing.md)');
            await until(()=>server.logs().includes('Preview rebuild failed'),'invalid rebuild');
            await sleep(800);assert.equal(await page.evaluate(()=>performance.timeOrigin),navigation);
            assert.equal(await page.getByRole('heading',{name:'Second edit'}).count(),1);
            await writeFile(source,'# Repaired edit');
            await page.getByRole('heading',{name:'Repaired edit'}).waitFor({timeout:5000});
            await page.goto(url+'topic/');await rm(topic);
            await page.getByRole('heading',{name:'Page not found'}).waitFor({timeout:5000});
            assert.equal(await page.locator('script[data-lume-preview-refresh]').count(),0);
            assert.ok(await page.locator('meta[http-equiv="Content-Security-Policy"]').count());
            await writeFile(topic,'# Restored topic');
            await until(async()=>await exists(path.join(output,'topic/index.html')),'restored topic committed');
            await sleep(900);assert.equal(await page.getByRole('heading',{name:'Page not found'}).count(),1);
            await page.reload();assert.equal(await page.getByRole('heading',{name:'Restored topic'}).count(),1);
            assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
            console.log(JSON.stringify({base,kind,getDuringGap,visibleMs:visible,latest:true,helperRetained:true,invalidReloads:0,genuine404Strict:true,restored404Manual:true,heads,externalRequests:outside.length}));
        }finally{release();await ctx.close();await external?.close();await server.close();}
    }
}finally{await browser.close();await rm(root,{recursive:true,force:true});}
