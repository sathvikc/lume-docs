// Actual installed CLI + Chromium, Unicode code/copy and failed watched build.
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
const cli=path.resolve(process.argv[2]);
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const root=await mkdtemp(path.join(os.tmpdir(),'lume-highlight-unicode-'));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label){
    const end=Date.now()+15000;
    while(Date.now()<end){if(await fn())return;await sleep(50);}
    throw Error('Timed out: '+label);
}
try{
    for(const base of ['/','/pkg/']){
        const dir=path.join(root,base==='/'?'root':'subpath');
        await mkdir(path.join(dir,'docs'),{recursive:true});
        const file=path.join(dir,'docs/index.md'),out=path.join(dir,'dist-docs/index.html');
        const put=code=>writeFile(file,'# Unicode\n\n```js\n'+code+'\n```');
        const first='const x = "😀漢é é𐍈";',last='const y = "𐍈 😀 café 中";';
        await put(first);
        await writeFile(path.join(dir,'lume.config.mjs'),`export default {base:${JSON.stringify(base)},theme:{
            copyCode:true,highlightCode({code}){
                if(code.includes("split-me")) {
                    const i=code.indexOf("😀")+1;
                    return [{text:code.slice(0,i),className:"lume-syntax-a"},{text:code.slice(i),className:"lume-syntax-b"}];
                }
                return Array.from(code,text=>({text,className:"lume-syntax-token"}));
            }}};`);
        const reservation=createServer();reservation.listen(0,'127.0.0.1');await once(reservation,'listening');
        const port=reservation.address().port;await new Promise(r=>reservation.close(r));
        const origin='http://127.0.0.1:'+port,url=origin+base;
        const child=spawn(process.execPath,[cli,'preview',String(port),'--watch'],{cwd:dir,stdio:['ignore','pipe','pipe']});
        let logs='';child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);
        const ctx=await browser.newContext(),noJs=await browser.newContext({javaScriptEnabled:false});
        try{
            await until(()=>logs.includes('Preview: '+origin),'preview');
            await ctx.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text;}}}));
            const page=await ctx.newPage(),off=await noJs.newPage();
            const errors=[];page.on('pageerror',e=>errors.push(String(e)));
            await page.goto(url);await off.goto(url);
            async function verify(expected){
                assert.equal(await page.locator('pre code').textContent(),expected);
                assert.ok(await page.locator('pre span').count());
                assert.notEqual(expected.indexOf('😀'),-1);
                assert.ok(!expected.includes('�'));
                await page.getByRole('button',{name:'Copy code'}).click();
                await page.waitForFunction(value=>window.copied===value,expected);
            }
            await verify(first+'\n');assert.equal(await off.locator('pre code').textContent(),first+'\n');
            const before=await readFile(out),navigation=await page.evaluate(()=>performance.timeOrigin);
            await put(first+' // split-me');
            await until(()=>logs.includes('Preview rebuild failed')&&logs.includes('splits a Unicode surrogate pair'),'rejected split');
            for(const command of ['check','build']){
                const result=spawnSync(process.execPath,[cli,command],{cwd:dir,encoding:'utf8'});
                assert.notEqual(result.status,0);assert.match(result.stderr,/theme.highlightCode failed for index.md \(js\).*splits a Unicode surrogate pair/);
            }
            await sleep(1200);
            assert.deepEqual(await readFile(out),before);
            assert.equal(await page.evaluate(()=>performance.timeOrigin),navigation);
            await verify(first+'\n');
            await put(last);
            await page.waitForFunction(text=>document.querySelector('pre code')?.textContent===text,last+'\n');
            await verify(last+'\n');await off.reload();assert.equal(await off.locator('pre code').textContent(),last+'\n');
            assert.deepEqual(errors,[]);
            console.log(JSON.stringify({base,wholeUnicode:true,splitRejected:true,exactCopy:true,failedReloads:0,lastGoodBytes:true,recovered:true,jsOff:true}));
        }finally{await ctx.close();await noJs.close();if(child.exitCode===null){child.kill();await once(child,'exit');}}
    }
}finally{await browser.close();await rm(root,{recursive:true,force:true});}
