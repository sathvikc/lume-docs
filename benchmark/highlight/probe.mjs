// Real installed generator, pinned SSR docs, optional Shiki and Chromium.
// Usage: node probe.mjs <prepared SSR checkout> <baseline CLI> <candidate CLI> <Shiki consumer dir>
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {createHash} from 'node:crypto';
import {cp,mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
const [ssr,oldCli,newCli,shiki]=process.argv.slice(2).map(p=>path.resolve(p));
if(!shiki||!process.env.PLAYWRIGHT_CORE||!process.env.CHROMIUM)throw Error('Missing arguments or browser paths');
assert.equal(execFileSync('git',['-C',ssr,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),'4a1ba45bad48ca07f1ddae4762004778d3ffd828');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const repo=fileURLToPath(new URL('../../',import.meta.url));
const root=await mkdtemp(path.join(shiki,'highlight-probe-'));
const hash=data=>createHash('sha256').update(data).digest('hex');
async function tree(dir,rel=''){
    const out=[];
    for(const e of (await readdir(path.join(dir,rel),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
        const p=path.join(rel,e.name);
        if(e.isDirectory())out.push(...await tree(dir,p));else out.push([p,hash(await readFile(path.join(dir,p)))]);
    }return out;
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function serve(cli,base,run){
    const server=createServer();server.listen(0,'127.0.0.1');await once(server,'listening');
    const port=server.address().port;await new Promise(r=>server.close(r));
    const origin='http://127.0.0.1:'+port;
    const child=spawn(process.execPath,[cli,'preview',String(port)],{cwd:root,env:{...process.env,LUME_DOCS_BASE:base},stdio:['ignore','pipe','pipe']});
    let logs='';child.stdout.on('data',x=>logs+=x);child.stderr.on('data',x=>logs+=x);
    try{
        const deadline=Date.now()+10000;while(!logs.includes('Preview: '+origin)&&Date.now()<deadline)await sleep(50);
        assert.match(logs,/Preview:/);return await run(origin);
    }finally{if(child.exitCode===null){child.kill();await once(child,'exit');}}
}
async function inspect(origin,base,manifest,highlighted,scheme='light'){
    const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:760},colorScheme:scheme});
    const outside=[];await ctx.route('**/*',r=>{if(!r.request().url().startsWith(origin+'/')){outside.push(r.request().url());return r.abort();}return r.continue();});
    const page=await ctx.newPage(),blocks={};let colored=0,minimum=Infinity,focus=false;
    try{
        for(const {route} of manifest){
            await page.goto(origin+base.slice(0,-1)+route);
            const result=await page.evaluate(()=>{
                const rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number);
                const lum=s=>rgb(s).map(v=>{const x=v/255;return x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4;}).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0);
                const ratios=[...document.querySelectorAll('pre.lume-highlighted')].flatMap(pre=>[pre,...pre.querySelectorAll('span')].map(el=>{
                    const a=lum(getComputedStyle(el).color),b=lum(getComputedStyle(pre).backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
                }));
                return {code:[...document.querySelectorAll('pre code')].map(n=>n.textContent),colored:document.querySelectorAll('pre.lume-highlighted').length,ratios,
                    script:document.querySelectorAll('script').length,overflow:document.documentElement.scrollWidth>innerWidth,
                    pre:[...document.querySelectorAll('pre')].every(p=>p.tabIndex===0),spans:[...document.querySelectorAll('pre span')].every(s=>s.tabIndex===-1)};
            });
            assert.ok(result.pre&&result.spans,route);assert.ok(!result.overflow,route);
            assert.equal(result.script,0,route);
            blocks[route]=result.code;colored+=result.colored;
            if(result.ratios.length)minimum=Math.min(minimum,...result.ratios);
            if(highlighted&&!focus&&result.colored){
                for(let i=0;i<180;i++){await page.keyboard.press('Tab');if(await page.evaluate(()=>document.activeElement?.tagName==='PRE')){focus=true;break;}}
            }
        }
        assert.deepEqual(outside,[]);
        if(highlighted){assert.ok(colored>0);assert.ok(minimum>=4.5);assert.ok(focus);}
        return {blocks,colored,minimum,focus};
    }finally{await ctx.close();}
}
try{
    for(const f of ['generated-content','lume.config.mjs','theme.css'])await cp(path.join(ssr,'site',f),path.join(root,f),{recursive:true});
    await cp(path.join(root,'lume.config.mjs'),path.join(root,'config-original.mjs'));
    for(const f of ['highlight-shiki.mjs','highlight-shiki.css'])await cp(path.join(repo,'docs/reference',f),path.join(root,f));
    const config=path.join(root,'lume.config.mjs');
    for(const base of ['/','/lume-ssr/']){
        const run=(cli,cmd)=>execFileSync(process.execPath,[cli,cmd],{cwd:root,env:{...process.env,LUME_DOCS_BASE:base},stdio:'inherit'});
        await writeFile(config,'export {default} from "./config-original.mjs";');
        run(oldCli,'build');const baseline=await tree(path.join(root,'dist-docs'));
        const manifest=JSON.parse(await readFile(path.join(root,'dist-docs/manifest.json'),'utf8'));
        const plain=await serve(oldCli,base,o=>inspect(o,base,manifest,false));
        run(newCli,'build');assert.deepEqual(await tree(path.join(root,'dist-docs')),baseline);
        await writeFile(config,'import cfg from "./config-original.mjs"; import highlightCode from "./highlight-shiki.mjs"; export default {...cfg,theme:{...cfg.theme,css:[cfg.theme.css,"highlight-shiki.css"],highlightCode}};');
        run(newCli,'check');run(newCli,'build');
        const light=await serve(newCli,base,o=>inspect(o,base,manifest,true,'light'));
        const dark=await serve(newCli,base,o=>inspect(o,base,manifest,true,'dark'));
        assert.deepEqual(light.blocks,plain.blocks);assert.deepEqual(dark.blocks,plain.blocks);
        await writeFile(config,'import cfg from "./config-original.mjs"; import highlightCode from "./highlight-shiki.mjs"; export default {...cfg,theme:{...cfg.theme,css:[cfg.theme.css,"highlight-shiki.css"],highlightCode,copyCode:true}};');
        run(newCli,'build');
        await serve(newCli,base,async origin=>{
            const ctx=await browser.newContext();try{
                await ctx.addInitScript(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text;}}});});
                const page=await ctx.newPage();await page.goto(origin+base.slice(0,-1)+'/docs/api-elements/');
                const code=await page.locator('pre code').first().textContent();
                assert.ok(await page.locator('pre.lume-highlighted span').count());
                await page.getByRole('button',{name:'Copy code'}).first().click();
                await page.waitForFunction(()=>typeof window.copied==='string');
                assert.equal(await page.evaluate(()=>window.copied),code);
            }finally{await ctx.close();}
        });
        console.log(JSON.stringify({base,pages:manifest.length,defaultFilesIdentical:baseline.length,blocks:Object.values(plain.blocks).flat().length,highlighted:light.colored,minContrast:light.minimum,darkContrast:dark.minimum,jsOff:true,mobile:true,keyboard:true,copyMockExact:true}));
    }
}finally{await browser.close();await rm(root,{recursive:true,force:true});}
