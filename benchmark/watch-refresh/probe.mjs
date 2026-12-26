// Installed CLI / real SSR documentation regression, plus versioned route controls.
// PLAYWRIGHT_CORE and CHROMIUM point to locally installed test tools.
import assert from 'node:assert/strict';
import { spawn,execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { cp,mkdir,mkdtemp,readFile,readdir,rm,writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import os from 'node:os';

const [sourceArg,oldArg,newArg]=process.argv.slice(2);
if(!sourceArg||!oldArg||!newArg||!process.env.PLAYWRIGHT_CORE||!process.env.CHROMIUM)
    throw Error('Usage: PLAYWRIGHT_CORE=<ESM path> CHROMIUM=<binary> node probe.mjs <prepared pinned SSR checkout> <baseline installed CLI> <candidate installed CLI>');
const [ssr,oldCli,newCli]=[sourceArg,oldArg,newArg].map(p=>path.resolve(p));
assert.equal(execFileSync('git',['-C',ssr,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),'4a1ba45bad48ca07f1ddae4762004778d3ffd828');
assert.equal(execFileSync(process.execPath,[oldCli,'--version'],{encoding:'utf8'}).trim(),'0.33.1');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const root=await mkdtemp(path.join(os.tmpdir(),'lume-watch-proof-'));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const hash=data=>createHash('sha256').update(data).digest('hex');
async function tree(dir,relative=''){
    const fields=[];
    for(const item of (await readdir(path.join(dir,relative),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
        const file=path.join(relative,item.name);
        if(item.isDirectory())fields.push(...await tree(dir,file));
        else fields.push([file,hash(await readFile(path.join(dir,file)))]);
    }
    return fields;
}
async function makeSite(name){
    const dir=path.join(root,name);await mkdir(dir);
    for(const f of ['generated-content','lume.config.mjs','theme.css'])await cp(path.join(ssr,'site',f),path.join(dir,f),{recursive:true});
    return dir;
}
async function openServer(cli,dir,base,watch=true){
    const reserve=createServer();reserve.listen(0,'127.0.0.1');await once(reserve,'listening');
    const port=reserve.address().port;await new Promise(r=>reserve.close(r));
    const origin='http://127.0.0.1:'+port;
    const processChild=spawn(process.execPath,[cli,'preview',String(port),...(watch?['--watch']:[])],{cwd:dir,env:{...process.env,LUME_DOCS_BASE:base},stdio:['ignore','pipe','pipe']});
    let logs='';processChild.stdout.on('data',b=>logs+=b);processChild.stderr.on('data',b=>logs+=b);
    const until=async(predicate,timeout=15000)=>{
        const deadline=Date.now()+timeout;
        while(Date.now()<deadline){
            if(predicate(logs))return;
            if(processChild.exitCode!==null)throw Error(logs);
            await sleep(50);
        }throw Error('Preview timed out: '+logs);
    };
    const close=async()=>{if(processChild.exitCode===null&&processChild.signalCode===null){processChild.kill();await once(processChild,'exit');}};
    try{await until(s=>s.includes('Preview: '+origin));}catch(e){await close();throw e;}
    return {origin,url:route=>origin+base.slice(0,-1)+route,until,close,logs:()=>logs};
}
async function context(browser,origin,enabled=true){
    const errors=[],outside=[],heads=[];
    const ctx=await browser.newContext({javaScriptEnabled:enabled});
    await ctx.route('**/*',route=>{
        const req=route.request();
        if(!req.url().startsWith(origin+'/')){outside.push(req.url());return route.abort();}
        if(req.method()==='HEAD')heads.push(req.url());
        return route.continue();
    });
    const page=await ctx.newPage();page.on('pageerror',err=>errors.push(String(err)));
    let loads=0;page.on('framenavigated',frame=>{if(frame===page.mainFrame())loads++;});
    return {page,ctx,errors,outside,heads,loads:()=>loads};
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
    for(const base of ['/', '/lume-ssr/']){
        const baseline=await makeSite('baseline-'+(base==='/'?'root':'subpath'));
        const candidate=await makeSite('candidate-'+(base==='/'?'root':'subpath'));
        const rel='generated-content/docs/api-elements.md', source=async dir=>readFile(path.join(dir,rel),'utf8');
        const original=await source(baseline);
        const put=(dir,extra)=>writeFile(path.join(dir,rel),original+'\n\n'+extra+'\n');
        const old=await openServer(oldCli,baseline,base);
        let baselineTree;
        try{
            baselineTree=await tree(path.join(baseline,'dist-docs'));
            const reader=await context(browser,old.origin);try{
                await reader.page.goto(old.url('/docs/api-elements/'));
                const loads=reader.loads();
                await put(baseline,'## Baseline edit proof');
                await old.until(s=>s.match(/Preview rebuilt/g)?.length===2);
                await sleep(1800);
                assert.equal(await reader.page.getByRole('heading',{name:'Baseline edit proof'}).count(),0);
                assert.equal(reader.loads(),loads);assert.equal(reader.heads.length,0);
                await reader.page.reload();assert.equal(await reader.page.getByRole('heading',{name:'Baseline edit proof'}).count(),1);
            }finally{await reader.ctx.close();}
        }finally{await old.close();}
        const watched=await openServer(newCli,candidate,base);
        try{
            assert.deepEqual(await tree(path.join(candidate,'dist-docs')),baselineTree);
            const first=await context(browser,watched.origin), second=await context(browser,watched.origin);
            const disabled=await context(browser,watched.origin,false), strict=await context(browser,watched.origin);
            try{
                const bookmark=watched.url('/docs/api-elements/?proof=1#user-content-jsx-setup');
                await first.page.goto(bookmark);assert.equal(await first.page.locator('#user-content-jsx-setup').count(),1);
                await second.page.goto(watched.url('/docs/api-rendering/'));
                await disabled.page.goto(bookmark);await strict.page.goto(watched.url('/_search/'));
                assert.equal(await first.page.locator('script[data-lume-preview-refresh]').count(),1);
                assert.equal(await strict.page.locator('script[data-lume-preview-refresh]').count(),0);
                const init=[first.loads(),second.loads(),disabled.loads(),strict.loads()];
                await first.page.keyboard.press('Tab');
                const start=performance.now();
                await put(candidate,'## Automatic edit proof');
                await first.page.getByRole('heading',{name:'Automatic edit proof'}).waitFor({timeout:5000});
                const visible=Math.round(performance.now()-start);
                await second.page.waitForFunction(()=>performance.getEntriesByType('navigation')[0]?.type==='reload',undefined,{timeout:5000});
                assert.equal(first.page.url(),bookmark);assert.ok(first.loads()>init[0]);assert.ok(second.loads()>init[1]);
                assert.equal(disabled.loads(),init[2]);assert.equal(strict.loads(),init[3]);
                const stable=await tree(path.join(candidate,'dist-docs')), counts=[first.loads(),second.loads()];
                await put(candidate,'## Bad edit proof\n\n[Broken](never-exists.md)');
                await watched.until(s=>s.includes('Preview rebuild failed'));
                await sleep(1300);
                assert.deepEqual(await tree(path.join(candidate,'dist-docs')),stable);
                assert.equal(first.loads(),counts[0]);assert.equal(second.loads(),counts[1]);
                assert.equal(await first.page.getByRole('heading',{name:'Automatic edit proof'}).count(),1);
                const repairedStart=performance.now();
                await put(candidate,'## Repaired edit proof');
                await first.page.getByRole('heading',{name:'Repaired edit proof'}).waitFor({timeout:5000});
                const repaired=Math.round(performance.now()-repairedStart);
                assert.equal(await disabled.page.getByRole('heading',{name:'Repaired edit proof'}).count(),0);
                await disabled.page.reload();assert.equal(await disabled.page.getByRole('heading',{name:'Repaired edit proof'}).count(),1);
                assert.equal(disabled.heads.length,0);assert.equal(strict.heads.length,0);
                await put(candidate,'## Intermediate save proof');await sleep(80);await put(candidate,'## Final save proof');
                await first.page.getByRole('heading',{name:'Final save proof'}).waitFor({timeout:5000});
                await sleep(1300);const settled=first.loads();await sleep(1000);assert.equal(first.loads(),settled);
                assert.equal(await first.page.getByRole('heading',{name:'Intermediate save proof'}).count(),0);
                assert.equal(first.page.url(),bookmark);
                for(const item of [first,second,disabled,strict]){assert.deepEqual(item.errors,[]);assert.deepEqual(item.outside,[]);}
                assert.ok(first.heads.length>0);assert.ok(second.heads.length>0);
                await writeFile(path.join(candidate,rel),original);
                await first.page.getByRole('heading',{name:'Final save proof'}).waitFor({state:'detached',timeout:5000});
                assert.deepEqual(await tree(path.join(candidate,'dist-docs')),baselineTree);
                console.log(JSON.stringify({base,baselineManual:true,editToVisibleMs:visible,repairToVisibleMs:repaired,failedBuildReloads:0,simultaneousTabs:2,strictManual:true,jsDisabledManual:true,productionFilesIdentical:baselineTree.length,latestStable:true,externalRequests:0}));
            }finally{await Promise.all([first,second,disabled,strict].map(item=>item.ctx.close()));}
        }finally{await watched.close();}
        const ordinary=await openServer(newCli,candidate,base,false);
        try{
            const r=await fetch(ordinary.url('/docs/api-elements/'));
            assert.equal(r.headers.get('x-lume-preview-revision'),null);
            assert.equal(await r.text(),await readFile(path.join(candidate,'dist-docs/docs/api-elements/index.html'),'utf8'));
        }finally{await ordinary.close();}
    }
    // Independent, explicit controls for page addition/deletion and the
    // version-picker fallback without mutating the real SSR fixture.
    const versioned=path.join(root,'versioned');await mkdir(versioned);
    for(const name of ['current','archived']){
        await mkdir(path.join(versioned,name));
        await writeFile(path.join(versioned,name,'index.md'),'# '+name);
        await writeFile(path.join(versioned,name,'topic.md'),'# Topic '+name);
    }
    const cfg={base:'/pkg/',collections:[{label:'Latest',source:'current',entry:'/docs/'},{label:'1.0',source:'archived',entry:'/docs/1.0/'}]};
    await writeFile(path.join(versioned,'lume.config.mjs'),'export default '+JSON.stringify(cfg));
    const v=await openServer(newCli,versioned,'/pkg/');
    try{
        const active=await context(browser,v.origin),archive=await context(browser,v.origin);
        try{
            await active.page.goto(v.url('/docs/topic/'));await archive.page.goto(v.url('/docs/1.0/topic/'));
            const oldLink=archive.page.getByRole('navigation',{name:'Documentation versions'}).locator('a',{hasText:'Latest'});
            assert.equal(await oldLink.getAttribute('href'),'/pkg/docs/topic/');
            await writeFile(path.join(versioned,'current/new.md'),'# Added page');
            await active.page.getByRole('link',{name:'Added page',exact:true}).waitFor({timeout:5000});
            await rm(path.join(versioned,'current/topic.md'));
            await active.page.getByRole('heading',{name:'Page not found'}).waitFor({timeout:5000});
            await archive.page.waitForFunction(()=>[...document.querySelectorAll('nav.versions a')].some(a=>a.textContent==='Latest (introduction)'&&a.getAttribute('href')==='/pkg/docs/'),undefined,{timeout:5000});
            assert.equal(active.page.url(),v.url('/docs/topic/'));
            await writeFile(path.join(versioned,'current/topic.md'),'# Restored topic');
            await v.until(s=>s.match(/Preview rebuilt/g)?.length===4);
            await sleep(900);assert.equal(await active.page.getByRole('heading',{name:'Page not found'}).count(),1);
            await active.page.reload();assert.equal(await active.page.getByRole('heading',{name:'Restored topic'}).count(),1);
            for(const item of [active,archive]){assert.deepEqual(item.errors,[]);assert.deepEqual(item.outside,[]);}
            console.log(JSON.stringify({versionedAddition:true,deletionReloadsTo404:true,archivePickerFallback:true,restored404Manual:true}));
        }finally{await Promise.all([active.ctx.close(),archive.ctx.close()]);}
    }finally{await v.close();}
}finally{await browser.close();await rm(root,{recursive:true,force:true});}
