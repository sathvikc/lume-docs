// Usage: node verify-print.mjs <rust> <arabic> <ssr> <installed-consumer> <chrome> <playwright-entry> <print.css-or-dash>
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'node:net';
import {createHash} from 'node:crypto';
const [rust,arabic,ssr,root,chrome,playwright,css]=process.argv.slice(2).map(p=>p==='-'?p:resolve(p));
const {chromium}=await import(pathToFileURL(playwright));
const pins=[
    [rust,'0dc9b6b273e51160f839868c1b8287a4e4221cec','src/ch03-02-data-types.md','b95f01913d25096145df62f13cd67b903fa2d11b','rust-lang/book'],
    [arabic,'f01222ab7c286f478053bd39b762f3c8603e85f3','src/ch03-02-data-types.md','64dbcc773809d12a482e0f3e5f71b731436e6983','Khaled-Ghallab/book-rust-ar'],
    [ssr,'285c7ec8d28d39566b0c004421ea4bb8f259f07d','docs/api-streams.md','a762f1a61b3979b4dc1cace68c47bb57b0c671e5','sathvikc/lume-ssr']
];
const git=(dir,...args)=>execFileSync('git',['-C',dir,...args],{encoding:'utf8'});
const source=pins.map(([dir,rev,file,blob])=>{assert.equal(git(dir,'rev-parse',rev+':'+file).trim(),blob);return git(dir,'show',rev+':'+file)});
const url=([,rev,file,,repo])=>'https://github.com/'+repo+'/blob/'+rev+'/'+file;
const put=async(file,body)=>{await mkdir(dirname(join(root,file)),{recursive:true});await writeFile(join(root,file),body)};
const ssrCode=[...source[2].matchAll(/^```js\n([\s\S]*?)\n```$/gm)].find(m=>m[1].includes('Promise.resolve(\'<Seasonal>\')'))[1];
assert(ssrCode.includes("const response = htmlResponse(Inventory, { props:"));
for(const [i,locale] of ['en','ar'].entries()){
    const [dir,rev]=pins[i],heading=source[i].match(/^## [^\n]+/)[0].slice(3);
    const tables=[...source[i].matchAll(/(^\|[^\n]+\n(?:\|[^\n]+\n)+)/gm)].slice(0,2).map(m=>m[0]);
    assert.equal(tables.length,2);
    const prose=source[i].split('\n\n')[1];
    const rustCode=source[i].match(/^```rust\n([\s\S]*?)\n```$/m)[1];
    const license=git(dir,'show',rev+':LICENSE-MIT');
    assert.equal(git(dir,'rev-parse',rev+':LICENSE-MIT').trim(),'25597d5838fa4cd7ff5c3c2bb1d1b4c3731eda7f');
    assert.equal(git(ssr,'rev-parse',pins[2][1]+':LICENSE').trim(),'f8e51e5afd2bddaefaf7a6101eacff9d4a20ac98');
    await put(locale+'/index.md','# '+(i?'الفهرس':'Navigation index')+'\n\n[Sample](sample.md)\n');
    await put(locale+'/sample.md','# '+heading+'\n\n'+prose+'\n\n## '+(i?'الأنواع':'Types')+'\n\n'+tables.join('\n')+'\n```rust\n'+rustCode+'\n```\n\n## Lume SSR example\n\n```js\n'+ssrCode+'\n```\n\n> [!NOTE]\n> '+(i?'مثال على القراءة':'Reading example: check the whole line.')+'\n\n<details>\n<summary>'+(i?'بدائل':'Optional example')+'</summary>\n\nPRINT-CLOSED-DETAILS-CONTROL\n\n</details>\n\n[Original reference]('+url(pins[i])+') · [SSR source]('+url(pins[2])+') · [License](license.md).\n');
    await put(locale+'/license.md','# License\n\n```text\n'+license.trimEnd()+'\n'+git(ssr,'show',pins[2][1]+':LICENSE').trimEnd()+'\n```\n');
}
const cli=(...args)=>execFileSync(process.execPath,[join(root,'node_modules/lume-docs/src/cli.js'),...args],{cwd:root,encoding:'utf8'});
assert(['0.32.1','0.32.2'].includes(cli('--version').trim()));
if(css!=='-')await put('print.css',await readFile(css));
const browser=await chromium.launch({executablePath:chrome,chromiumSandbox:true});
await mkdir(join(root,'pdf'),{recursive:true});
const observations=[];
try{for(const base of ['/','/project/']){
    await put('lume.config.mjs','export default '+JSON.stringify({base,callouts:true,theme:{brand:'PRINT-NAVIGATION-CONTROL',...(css==='-'?{}:{css:'print.css'})},collections:[{source:'en',entry:'/en/',label:'English',lang:'en',versioned:false},{source:'ar',entry:'/ar/',label:'العربية',lang:'ar',dir:'rtl',versioned:false}]})+'\n');
    cli('check');cli('build');
    const reserve=createServer();await new Promise(r=>reserve.listen(0,'127.0.0.1',r));const port=reserve.address().port;await new Promise(r=>reserve.close(r));
    const server=spawn(process.execPath,[join(root,'node_modules/lume-docs/src/cli.js'),'preview',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
    let output='';server.stdout.on('data',b=>output+=b);
    try{
        const deadline=Date.now()+10000;while(!output.includes('Preview:')){assert(server.exitCode===null&&Date.now()<deadline);await new Promise(r=>setTimeout(r,30))}
        const origin='http://127.0.0.1:'+port;
        for(const locale of ['en','ar'])for(const colorScheme of ['light','dark']){
            const ctx=await browser.newContext({viewport:{width:1280,height:800},javaScriptEnabled:false,colorScheme});
            try{
                await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
                const p=await ctx.newPage();
                assert.equal((await p.goto(origin+base+locale+'/sample/')).status(),200);
                const screen=await p.evaluate(()=>({article:document.querySelector('article').getBoundingClientRect().width,code:getComputedStyle(document.querySelector('pre')).whiteSpace,nav:getComputedStyle(document.querySelector('header')).display}));
                const screenHash=createHash('sha256').update(await p.screenshot({animations:'disabled'})).digest('hex');
                await p.emulateMedia({media:'print',colorScheme});
                const print=await p.evaluate(()=>({article:document.querySelector('article').getBoundingClientRect().width,code:getComputedStyle(document.querySelector('pre')).whiteSpace,nav:getComputedStyle(document.querySelector('header')).display,color:getComputedStyle(document.body).color,bg:getComputedStyle(document.body).backgroundColor}));
                const key=(base==='/'?'root':'sub')+'-'+locale+'-'+colorScheme;
                await p.pdf({path:join(root,'pdf',key+'.pdf'),format:'A4',printBackground:false,margin:{top:'12mm',right:'12mm',bottom:'12mm',left:'12mm'}});
                observations.push({key,screen,screenHash,print});
                if(locale==='en'&&colorScheme==='light'){
                    // Explicitly open by reader action; no CSS exposes closed details.
                    await p.emulateMedia({media:'screen',colorScheme});
                    await p.locator('article summary').click();
                    assert(await p.locator('article details').evaluate(el=>el.open));
                    await p.emulateMedia({media:'print',colorScheme});
                    await p.pdf({path:join(root,'pdf',key+'-open.pdf'),format:'A4',printBackground:false,margin:{top:'12mm',right:'12mm',bottom:'12mm',left:'12mm'}});
                }
            }finally{await ctx.close()}
        }
    }finally{if(server.exitCode===null)await new Promise(r=>{server.once('exit',r);server.kill()})}
}}finally{await browser.close()}
console.log(JSON.stringify(observations,null,2));
