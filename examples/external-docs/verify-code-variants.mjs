// Installed consumer, pinned upstream checkout, approved browser executable and
// absolute Playwright entry (node_modules/playwright/index.mjs).
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'node:net';
import {createHash} from 'node:crypto';
const [checkout,root,chrome,playwright]=process.argv.slice(2).map(p=>resolve(p));
const {chromium}=await import(pathToFileURL(playwright));
const revision='82705dd4c47e349ca05fab497283b5fa618f43b7',source='docs/en/guide/getting-started.md';
const git=(...args)=>execFileSync('git',['-C',checkout,...args],{encoding:'utf8'});
assert.equal(git('rev-parse',revision+':'+source).trim(),'baa26f2b7bccf8b6bc7191cc0b499dd1d4c1a328');
assert.equal(git('rev-parse',revision+':LICENSE').trim(),'93a897153237ffe428d1b9ad5660a22e9e0b9ca9');
const license=git('show',revision+':LICENSE'),original=git('show',revision+':'+source);
const groups=[...original.matchAll(/^::: code-group\n([\s\S]*?)\n:::\s*$/gm)].slice(0,2);
assert.equal(groups.length,2);
const blocks=groups.map(g=>[...g[1].matchAll(/^```sh \[([^\]]+)\]\n([\s\S]*?)\n```$/gm)].map(m=>({name:m[1],code:m[2]})));
assert.deepEqual(blocks.map(b=>b.length),[6,5]);
const expected=blocks.flat().map(b=>b.code+'\n');
const sourceLink='[Original MIT source](https://github.com/vuejs/vitepress/blob/'+revision+'/'+source+') · [License](license.md).\n';
const put=async(f,body)=>{await mkdir(dirname(join(root,f)),{recursive:true});await writeFile(join(root,f),body)};
const fenced=b=>'```sh\n'+b.code+'\n```\n';
const label=b=>'**'+b.name+'**\n\n'+fenced(b);
const page=(mode,rtl)=>'# '+(rtl?'أوامر التثبيت':'Installation commands')+'\n\n'+groups.map((g,i)=>{
    const heading='## '+(rtl?['التثبيت','البدء'][i]:['Install','Initialize'][i])+'\n\n';
    if(mode==='raw')return heading+g[0]+'\n';
    if(mode==='flat')return heading+blocks[i].map(label).join('\n');
    return heading+label(blocks[i][0])+'\n<details>\n<summary>'+(rtl?'مديرو الحزم الآخرون':'Other package managers')+'</summary>\n\n'+blocks[i].slice(1).map(label).join('\n')+'\n</details>\n';
}).join('\n')+'\n'+sourceLink+'\n[Next step](next.md#continue).\n\n<img src="bad" onerror="alert(1)">\n';
for(const [folder,rtl] of [['en',false],['ar',true]]){
    await put(folder+'/index.md','# Guide\n\n[Commands](compact.md)\n');
    for(const mode of ['raw','flat','compact'])await put(folder+'/'+mode+'.md',page(mode,rtl));
    await put(folder+'/next.md','# Next\n\n## Continue\n');
    await put(folder+'/license.md','# Source license\n\n```text\n'+license.trimEnd()+'\n```\n');
}
const cli=(...args)=>execFileSync(process.execPath,[join(root,'node_modules/lume-docs/src/cli.js'),...args],{cwd:root,encoding:'utf8'});
assert.equal(cli('--version').trim(),'0.32.1');
const inventory=async()=>Object.fromEntries(await Promise.all((await readdir(join(root,'dist-docs'),{recursive:true,withFileTypes:true})).filter(e=>e.isFile()).map(async e=>{const p=join(e.parentPath,e.name);return [p.slice(join(root,'dist-docs').length+1),createHash('sha256').update(await readFile(p)).digest('hex')]})));
const browser=await chromium.launch({executablePath:chrome,chromiumSandbox:true});
const results=[];
try{
for(const base of ['/','/project/']){
    await put('lume.config.mjs','export default '+JSON.stringify({base,headingIds:'github',collections:[{source:'en',entry:'/en/',label:'English',lang:'en',versioned:false},{source:'ar',entry:'/ar/',label:'العربية',lang:'ar',dir:'rtl',versioned:false}]})+'\n');
    cli('check');cli('build');const before=await inventory();cli('build');assert.deepEqual(await inventory(),before);
    const reserve=createServer();await new Promise(r=>reserve.listen(0,'127.0.0.1',r));const port=reserve.address().port;await new Promise(r=>reserve.close(r));
    const server=spawn(process.execPath,[join(root,'node_modules/lume-docs/src/cli.js'),'preview',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
    let output='';server.stdout.on('data',b=>output+=b);
    try{
        const deadline=Date.now()+10000;while(!output.includes('Preview:')){assert(server.exitCode===null&&Date.now()<deadline);await new Promise(r=>setTimeout(r,30))}
        const origin='http://127.0.0.1:'+port;
        for(const locale of ['en','ar'])for(const width of [320,1280])for(const js of [false,true]){
            const ctx=await browser.newContext({viewport:{width,height:800},javaScriptEnabled:js});
            try{
                const p=await ctx.newPage();const open=async mode=>{assert.equal((await p.goto(origin+base+locale+'/'+mode+'/')).status(),200);assert.deepEqual(await p.locator('article pre code').allTextContents(),expected);assert.equal(await p.locator('article img, article script').count(),0);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));};
                await open('raw');assert((await p.locator('article').textContent()).includes('::: code-group'));assert.equal(await p.locator('article details').count(),0);
                await open('flat');const flat=await p.locator('article').evaluate(el=>Math.round(el.getBoundingClientRect().height));
                await open('compact');assert.equal(await p.locator('article details').count(),2);assert.equal(await p.locator('article summary').count(),2);assert.equal(await p.locator('article pre:visible').count(),2);
                const closed=await p.locator('article').evaluate(el=>Math.round(el.getBoundingClientRect().height));
                assert(closed<flat);
                for(const control of await p.locator('article summary').all()){
                    await control.focus();assert.equal(await control.evaluate(el=>el===document.activeElement),true);
                    await p.keyboard.press('Enter');assert.equal(await control.evaluate(el=>el.parentElement.open),true);
                    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
                }
                assert.equal(await p.locator('article pre:visible').count(),11);
                if(locale==='ar')for(const pre of await p.locator('article pre').all())assert.equal(await pre.evaluate(el=>getComputedStyle(el).direction),'ltr');
                const expanded=await p.locator('article').evaluate(el=>Math.round(el.getBoundingClientRect().height));
                const first=p.locator('article summary').first();await first.focus();await p.keyboard.press('Space');assert.equal(await first.evaluate(el=>el.parentElement.open),false);
                const link=p.locator('article a').filter({hasText:'Next step'});await link.focus();await Promise.all([p.waitForURL('**'+base+locale+'/next/#continue'),p.keyboard.press('Enter')]);assert(p.url().endsWith(base+locale+'/next/#continue'));assert.equal(await p.locator('#continue').count(),1);
                results.push({base,locale,width,js,flat,closed,expanded});
            }finally{await ctx.close();}
        }
        for(const locale of ['en','ar'])for(const mode of ['raw','flat','compact']){
            const path=locale+'/'+mode+'/index.html',url=origin+base+locale+'/'+mode+'/';
            const get=await fetch(url),head=await fetch(url,{method:'HEAD'});
            assert.equal(get.status,200);assert.equal(createHash('sha256').update(Buffer.from(await get.arrayBuffer())).digest('hex'),before[path]);assert.equal(head.status,200);assert.equal(head.headers.get('content-type'),get.headers.get('content-type'));
        }
    }finally{if(server.exitCode===null)await new Promise(r=>{server.once('exit',r);server.kill()});}
}
}finally{await browser.close()}
console.log(JSON.stringify({commands:expected.length,contexts:results},null,2));
