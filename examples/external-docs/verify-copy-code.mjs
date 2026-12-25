// Usage: node verify-copy-code.mjs <vitepress> <ssr> <consumer> <chrome> <playwright entry> baseline|candidate
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {mkdir,writeFile,readFile,readdir} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'node:net';
import {createHash} from 'node:crypto';
const [vite,ssr,root,chrome,playwright]=process.argv.slice(2,7).map(p=>resolve(p)),candidate=process.argv[7]==='candidate';
const {chromium}=await import(pathToFileURL(playwright));
const git=(dir,...args)=>execFileSync('git',['-C',dir,...args],{encoding:'utf8'});
const vp='82705dd4c47e349ca05fab497283b5fa618f43b7',vf='docs/en/guide/getting-started.md',
    sp='7495077c936a317c094e2a6425d4cb707e7d8757',sf='docs/api-streams.md';
for(const [dir,rev,file,blob,license] of [[vite,vp,vf,'baa26f2b7bccf8b6bc7191cc0b499dd1d4c1a328','93a897153237ffe428d1b9ad5660a22e9e0b9ca9'],[ssr,sp,sf,'a762f1a61b3979b4dc1cace68c47bb57b0c671e5','f8e51e5afd2bddaefaf7a6101eacff9d4a20ac98']]){
    assert.equal(git(dir,'rev-parse',rev+':'+file).trim(),blob);
    assert.equal(git(dir,'rev-parse',rev+':LICENSE').trim(),license);
}
const group=git(vite,'show',vp+':'+vf).match(/^::: code-group\n([\s\S]*?)\n:::\s*$/m)[1];
const commands=[...group.matchAll(/^```sh \[([^\]]+)\]\n([\s\S]*?)\n```$/gm)].slice(0,2).map(m=>m[2]);
assert.equal(commands.length,2);
const example=[...git(ssr,'show',sp+':'+sf).matchAll(/^```js\n([\s\S]*?)\n```$/gm)].find(m=>m[1].includes("Promise.resolve('<Seasonal>')"))[1];
const synthetic='const literal = "<script>alert(1)</script>&";\n  // trailing spaces  ';
const expected=[commands[0],example,example,synthetic,commands[1]].map(s=>s+'\n');
const put=async(f,body)=>{await mkdir(dirname(join(root,f)),{recursive:true});await writeFile(join(root,f),body)};
const fence=(lang,text)=>'```'+lang+'\n'+text+'\n```\n';
await put('public.mjs','// #region inventory\n'+example+'\n// #endregion inventory\n');
for(const locale of ['en','ar','off']){
    await put(locale+'/index.md','# '+(locale==='ar'?'أمثلة':'Examples')+'\n\nInline `code`.\n\n## navigator\n\n## document\n\n## window\n\n'+fence('sh',commands[0])+'\n'+fence('js',example)+'\n'+fence('js snippet=inventory','').replace('\n\n```','\n```')+'\n'+fence('js',synthetic)+'\n<details>\n<summary>'+(locale==='ar'?'بدائل':'Alternatives')+'</summary>\n\n'+fence('sh',commands[1])+'\n</details>\n\n[Source](https://github.com/vuejs/vitepress/blob/'+vp+'/'+vf+') · [SSR](https://github.com/sathvikc/lume-ssr/blob/'+sp+'/'+sf+') · [License](license.md).\n\n<script>window.BAD=true</script>\n');
    await put(locale+'/license.md','# License\n\n'+git(vite,'show',vp+':LICENSE').trimEnd()+'\n\n'+git(ssr,'show',sp+':LICENSE').trimEnd()+'\n');
    await put(locale+'/empty.md','# No examples\n\nPlain text.\n');
    await put(locale+'/demo.md','# Demo\n\n'+fence('js','const value = 1;'));
    await put(locale+'/synthetic.md','# Isolated clipboard probe\n\n'+fence('text','SYNTHETIC-LUME-COPY-PROBE'));
}
const cli=(...args)=>execFileSync(process.execPath,[join(root,'node_modules/lume-docs/src/cli.js'),...args],{cwd:root,encoding:'utf8'});
assert.equal(cli('--version').trim(),candidate?'0.33.1':'0.32.3');
const hashes=async()=>Object.fromEntries(await Promise.all((await readdir(join(root,'dist-docs'),{recursive:true,withFileTypes:true})).filter(e=>e.isFile()).map(async e=>{const file=join(e.parentPath,e.name);return [file.slice(join(root,'dist-docs').length+1),createHash('sha256').update(await readFile(file)).digest('hex')]})));
const config=(base,enabled)=>({base,search:true,headingIds:base==='/'?'safe':'github',...(enabled?{theme:{copyCode:true}}:{}),collections:['en','ar','off'].map(locale=>({
    label:locale,source:locale,entry:'/'+locale+'/',lang:locale==='ar'?'ar':'en',...(locale==='ar'?{dir:'rtl',messages:enabled?{copyCode:'نسخ <script>',copyFailed:'تعذر النسخ'}:{}}:{}),
    ...(enabled&&locale==='off'?{theme:{copyCode:false}}:{}),snippets:{inventory:{file:'public.mjs',region:'inventory'}},
    navigation:[{title:'Examples',pages:[{file:'index.md'},{file:'license.md'},{file:'empty.md'},{file:'synthetic.md'},{file:'demo.md',trustedDemo:{title:'Demo',markup:'<p>Trusted demo</p>',stylesheet:'p{color:green}',script:'document.title="Demo"'}}]}]
}))});
const browser=await chromium.launch({executablePath:chrome,chromiumSandbox:true});
const results={mounts:[],mockWrites:0,visibilityProbes:0,realWrite:'not attempted'};
try{for(const base of ['/','/project/']){
    await put('lume.config.mjs','export default '+JSON.stringify(config(base,false))+'\n');cli('check');cli('build');
    const disabled=await hashes();await put('disabled-'+(base==='/'?'root':'project')+'.json',JSON.stringify(disabled));
    if(candidate){await put('lume.config.mjs','export default '+JSON.stringify(config(base,true))+'\n');cli('check');cli('build');}
    const generated=await hashes();
    if(candidate){
        assert(generated['_lume/copy-code.js']&&generated['_lume/copy-code.css']);
        for(const [file,hash] of Object.entries(disabled)){
            if(/^(en|ar)\/(index\.html|synthetic\/index\.html)$/.test(file))assert.notEqual(generated[file],hash);
            else assert.equal(generated[file],hash,file);
        }
    }
    const reserve=createServer();await new Promise(r=>reserve.listen(0,'127.0.0.1',r));const port=reserve.address().port;await new Promise(r=>reserve.close(r));
    const child=spawn(process.execPath,[join(root,'node_modules/lume-docs/src/cli.js'),'preview',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
    let out='';child.stdout.on('data',b=>out+=b);
    try{
        const deadline=Date.now()+10000;while(!out.includes('Preview:')){assert(child.exitCode===null&&Date.now()<deadline);await new Promise(r=>setTimeout(r,30))}
        const origin='http://127.0.0.1:'+port;
        for(const locale of ['en','ar','off'])for(const js of [false,true]){
            const ctx=await browser.newContext({viewport:{width:320,height:800},javaScriptEnabled:js});
            try{
                // All ordinary interactions are with a synthetic instrumented API.
                // No real clipboard read, write, or permissions in these contexts.
                if(js)await ctx.addInitScript(()=>{
                    window.__writes=[];window.__pending=[];window.__mode='success';
                    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:text=>{
                        window.__writes.push(text);
                        if(window.__mode==='deny')return Promise.reject(new Error('denied'));
                        if(window.__mode==='pending')return new Promise((resolve,reject)=>window.__pending.push({resolve,reject}));
                        return Promise.resolve();
                    }}});
                });
                const p=await ctx.newPage();assert.equal((await p.goto(origin+base+locale+'/')).status(),200);
                assert.deepEqual(await p.locator('article pre>code').allTextContents(),expected);
                assert.equal(await p.locator('article script').count(),0);
                const enabled=candidate&&locale!=='off'&&js;
                assert.equal(await p.locator('.lume-copy-controls button').count(),enabled?5:0);
                assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
                if(!enabled){assert(await p.locator('article pre code').first().evaluate(el=>getComputedStyle(el).userSelect!=='none'));continue;}
                const all=p.locator('.lume-copy-controls button');
                assert.equal(await all.filter({visible:true}).count(),4);
                assert.equal(await p.evaluate(()=>window.__writes.length),0);
                await all.first().evaluate(el=>el.click());assert.equal(await p.evaluate(()=>window.__writes.length),0);
                await p.evaluate(async()=>{
                    const original=document.querySelector('script[src*="copy-code"]'),script=document.createElement('script');
                    for(const attr of original.attributes)script.setAttribute(attr.name,attr.value);
                    await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject;document.body.append(script)});
                });
                assert.equal(await all.count(),5); // duplicate execution is idempotent
                await p.emulateMedia({media:'print'});assert.equal(await all.filter({visible:true}).count(),0);
                await p.emulateMedia({media:'screen'});
                await p.locator('article pre').first().evaluate(el=>el.style.display='none');
                await all.first().click();
                assert.equal(await p.evaluate(()=>window.__writes.length),0);
                await p.locator('article pre').first().evaluate(el=>el.style.display='');
                for(let i=0;i<4;i++){
                    const button=all.nth(i);await button.focus();await p.keyboard.press(i%2?'Space':'Enter');
                    await p.waitForFunction(n=>window.__writes.length===n,i+1);
                    assert.equal(await button.evaluate(el=>document.activeElement===el),true);
                }
                await p.locator('article summary').click();assert.equal(await all.filter({visible:true}).count(),5);
                await all.last().click();assert.deepEqual(await p.evaluate(()=>window.__writes),expected);
                const first=all.first(),status=p.locator('.lume-copy-controls [role=status]').first();
                const copied=await status.textContent();assert.equal(copied,'Copied');
                if(locale==='ar'){assert.equal(await first.textContent(),'نسخ <script>');assert.equal(await status.getAttribute('lang'),'en');assert.equal(await status.getAttribute('dir'),'ltr');}
                await p.evaluate(()=>window.__mode='deny');await first.click();
                await p.waitForFunction(()=>document.querySelector('.lume-copy-controls [role=status]').textContent.includes(document.documentElement.lang==='ar'?'تعذر النسخ':'Could not copy'));
                assert(await first.evaluate(el=>document.activeElement===el));
                await p.evaluate(()=>window.__mode='pending');await first.click();await first.click();
                await p.evaluate(()=>window.__pending[1].resolve());await p.waitForFunction(()=>document.querySelector('.lume-copy-controls [role=status]').textContent==='Copied');
                await p.evaluate(()=>window.__pending[0].reject(new Error('late')));assert.equal(await status.textContent(),'Copied');
                await first.click();await p.evaluate(()=>{const control=document.querySelector('.lume-copy-controls');window.__detachedStatus=control.querySelector('[role=status]');control.remove();window.__pending[2].reject(new Error('gone'))});
                assert.equal(await p.evaluate(()=>window.__detachedStatus.textContent),'');
                results.mockWrites+=(await p.evaluate(()=>window.__writes.length));
                for(const path of ['empty/','demo/','_search/']){
                    await p.goto(origin+base+locale+'/'+path);
                    assert.equal(await p.locator('script[src*="copy-code"]').count(),0);
                    assert.equal(await p.locator('.lume-copy-controls').count(),0);
                }
            }finally{await ctx.close()}
        }
        if(candidate){
            // Visibility regression: no fallback when the native API is
            // missing or throws, and always check again at trusted activation.
            for(const mode of ['missing','throws','false']){
                const ctx=await browser.newContext();try{
                    await ctx.addInitScript(mode=>{
                        window.__writes=[];
                        Object.defineProperty(navigator,'clipboard',{value:{writeText:text=>{window.__writes.push(text);return Promise.resolve()}}});
                        Object.defineProperty(Element.prototype,'checkVisibility',{configurable:true,value:mode==='missing'?undefined:mode==='throws'?()=>{throw Error('unavailable')}:()=>false});
                    },mode);
                    const p=await ctx.newPage();await p.goto(origin+base+'en/');
                    assert.equal(await p.locator('.lume-copy-controls').count(),0);
                    assert.deepEqual(await p.locator('article pre>code').allTextContents(),expected);
                    assert.equal(await p.evaluate(()=>window.__writes.length),0);results.visibilityProbes++;
                }finally{await ctx.close()}
            }
            const visibility=await browser.newContext();try{
                await visibility.addInitScript(()=>{
                    window.__writes=[];window.__pending=[];window.__mode='success';
                    Object.defineProperty(navigator,'clipboard',{value:{writeText:text=>{
                        window.__writes.push(text);
                        return window.__mode==='pending'?new Promise(resolve=>window.__pending.push(resolve)):Promise.resolve();
                    }}});
                });
                const p=await visibility.newPage();await p.goto(origin+base+'en/');
                const first=p.locator('.lume-copy-controls button').first(),status=p.locator('.lume-copy-controls [role=status]').first();
                const firstCode=p.locator('article pre>code').first();
                const clear=()=>p.evaluate(()=>document.querySelector('.lume-copy-controls [role=status]').textContent='');
                const noWrite=async()=>{assert.equal(await p.evaluate(()=>window.__writes.length),0);results.visibilityProbes++};
                // Include every real ancestor (including body/root); a zero
                // opacity element can still receive trusted pointer events.
                const count=await firstCode.evaluate(node=>{let n=0;for(;node;node=node.parentElement)n++;return n});
                for(let depth=0;depth<count;depth++){
                    await clear();
                    await firstCode.evaluate((node,depth)=>{for(let i=0;i<depth;i++)node=node.parentElement;node.style.opacity='0'},depth);
                    await first.click({force:true});await noWrite();
                    await firstCode.evaluate((node,depth)=>{for(let i=0;i<depth;i++)node=node.parentElement;node.style.opacity=''},depth);
                }
                for(const prop of ['display','visibility','contentVisibility','hidden']){
                    await clear();
                    await firstCode.evaluate((node,prop)=>{const pre=node.parentElement;if(prop==='hidden')pre.hidden=true;else pre.style[prop]=prop==='display'?'none':'hidden'},prop);
                    await first.click();await noWrite();
                    await firstCode.evaluate((node,prop)=>{const pre=node.parentElement;if(prop==='hidden')pre.hidden=false;else pre.style[prop]=''},prop);
                }
                for(const mode of ['missing','throws','false']){
                    await clear();
                    await p.evaluate(mode=>{window.__nativeCheck=Element.prototype.checkVisibility;Element.prototype.checkVisibility=mode==='missing'?undefined:mode==='throws'?()=>{throw Error('unavailable')}:()=>false},mode);
                    await first.click();await noWrite();assert.equal(await status.textContent(),'');
                    await p.evaluate(()=>Element.prototype.checkVisibility=window.__nativeCheck);
                }
                // Successful write initiation must not announce late success
                // after code, controls or native visibility become unavailable.
                await p.evaluate(()=>window.__mode='pending');
                for(const mode of ['code','button','missing','throws','false','details']){
                    const button=mode==='details'?p.locator('.lume-copy-controls button').last():first;
                    const label=mode==='details'?p.locator('.lume-copy-controls [role=status]').last():status;
                    if(mode==='details')await p.locator('article summary').click();
                    await button.click();
                    await p.evaluate(mode=>{
                        const button=mode==='details'?[...document.querySelectorAll('.lume-copy-controls button')].at(-1):document.querySelector('.lume-copy-controls button');
                        if(mode==='details')button.closest('details').open=false;
                        else if(mode==='code')document.querySelector('article pre').style.opacity='0';
                        else if(mode==='button')button.style.opacity='0';
                        else {window.__nativeCheck=Element.prototype.checkVisibility;Element.prototype.checkVisibility=mode==='missing'?undefined:mode==='throws'?()=>{throw Error('unavailable')}:()=>false}
                        window.__pending.at(-1)();
                    },mode);
                    assert.equal(await label.textContent(),'');results.visibilityProbes++;
                    await p.evaluate(mode=>{
                        if(mode==='code')document.querySelector('article pre').style.opacity='';
                        else if(mode==='button')document.querySelector('.lume-copy-controls button').style.opacity='';
                        else if(mode!=='details')Element.prototype.checkVisibility=window.__nativeCheck;
                    },mode);
                }
                await p.evaluate(()=>window.__mode='success');await first.click();
                await p.waitForFunction(()=>document.querySelector('.lume-copy-controls [role=status]').textContent==='Copied');
                assert.equal(await p.evaluate(()=>window.__writes.length),7);
            }finally{await visibility.close()}
            const absent=await browser.newContext();try{await absent.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}));const p=await absent.newPage();await p.goto(origin+base+'en/');assert.equal(await p.locator('.lume-copy-controls').count(),0)}finally{await absent.close()}
            // Strict host CSP works with same-origin external JS, and
            // script-src none leaves selectable original code without controls.
            for(const policy of ["default-src 'self'; script-src 'self'","default-src 'self'; script-src 'none'"]){
                const ctx=await browser.newContext();
                try{
                    await ctx.route(origin+base+'en/',async route=>{const response=await route.fetch();await route.fulfill({response,headers:{...response.headers(),'content-security-policy':policy}})});
                    await ctx.addInitScript(()=>{window.__writes=[];Object.defineProperty(navigator,'clipboard',{value:{writeText:text=>{window.__writes.push(text);return Promise.resolve()}}})});
                    const p=await ctx.newPage();await p.goto(origin+base+'en/');
                    assert.deepEqual(await p.locator('article pre>code').allTextContents(),expected);
                    const count=await p.locator('.lume-copy-controls button').count();
                    assert.equal(count,policy.endsWith("'self'")?5:0);
                    if(count){await p.locator('.lume-copy-controls button').first().click();assert.deepEqual(await p.evaluate(()=>window.__writes),[expected[0]])}
                }finally{await ctx.close()}
            }
            // Actual insecure non-local origin intercepted entirely in this
            // disposable browser, no outside network or clipboard operation.
            const insecure=await browser.newContext();try{
                await insecure.route('**/*',async route=>{
                    const url=new URL(route.request().url());
                    const path=url.pathname;
                    const local=path===base+'en/'?'en/index.html':path.startsWith(base)?path.slice(base.length):'';
                    if(!['en/index.html','_lume/site.css','_lume/copy-code.css','_lume/copy-code.js'].includes(local))return route.abort();
                    await route.fulfill({status:200,body:await readFile(join(root,'dist-docs',local)),contentType:local.endsWith('.js')?'text/javascript':local.endsWith('.css')?'text/css':'text/html'});
                });
                const p=await insecure.newPage();await p.goto('http://copy.invalid'+base+'en/');assert.equal(await p.evaluate(()=>window.isSecureContext),false);assert.equal(await p.locator('.lume-copy-controls button').count(),0);
            }finally{await insecure.close()}
            // One isolated synthetic write only, without reading any clipboard,
            // requesting permissions, browsing elsewhere or using real content.
            if(base==='/'){
                const ctx=await browser.newContext();try{
                    const p=await ctx.newPage();await p.goto(origin+base+'en/synthetic/');
                    if(await p.locator('.lume-copy-controls button').count()){
                        await p.locator('.lume-copy-controls button').click();
                        await p.waitForFunction(()=>document.querySelector('.lume-copy-controls [role=status]').textContent!=='');
                        results.realWrite=await p.locator('.lume-copy-controls [role=status]').textContent();
                    }else results.realWrite='API unavailable';
                }finally{await ctx.close()}
            }
        }
        results.mounts.push({base,files:Object.keys(generated).length,disabledFiles:Object.keys(disabled).length});
    }finally{if(child.exitCode===null)await new Promise(r=>{child.once('exit',r);child.kill()})}
}}finally{await browser.close()}
console.log(JSON.stringify(results,null,2));
