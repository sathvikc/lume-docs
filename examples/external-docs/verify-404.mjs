// Usage: node verify-404.mjs <rust> <arabic> <consumer> <chrome> <playwright entry> baseline|candidate
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {mkdir,writeFile,readFile,rm,symlink} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'node:net';
import {request} from 'node:http';
const [rust,arabic,root,chrome,playwright]=process.argv.slice(2,7).map(p=>resolve(p)),fixed=process.argv[7]==='candidate';
const {chromium}=await import(pathToFileURL(playwright));
const pins=[
    [rust,'0dc9b6b273e51160f839868c1b8287a4e4221cec','b95f01913d25096145df62f13cd67b903fa2d11b','rust-lang/book'],
    [arabic,'f01222ab7c286f478053bd39b762f3c8603e85f3','64dbcc773809d12a482e0f3e5f71b731436e6983','Khaled-Ghallab/book-rust-ar']
];
const git=(dir,...args)=>execFileSync('git',['-C',dir,...args],{encoding:'utf8'});
const put=async(file,body)=>{await mkdir(dirname(join(root,file)),{recursive:true});await writeFile(join(root,file),body)};
for(const [i,locale] of ['en','ar'].entries()){
    const [dir,rev,blob,repo]=pins[i],file='src/ch03-02-data-types.md';
    assert.equal(git(dir,'rev-parse',rev+':'+file).trim(),blob);
    assert.equal(git(dir,'rev-parse',rev+':LICENSE-MIT').trim(),'25597d5838fa4cd7ff5c3c2bb1d1b4c3731eda7f');
    const source=git(dir,'show',rev+':'+file),heading=source.match(/^## [^\n]+/)[0].slice(3),prose=source.split('\n\n')[1];
    await put(locale+'/index.md','# '+heading+'\n\n'+prose+'\n\n[Source](https://github.com/'+repo+'/blob/'+rev+'/'+file+') · [License](license.md).\n');
    await put(locale+'/license.md','# License\n\n```text\n'+git(dir,'show',rev+':LICENSE-MIT').trimEnd()+'\n```\n');
}
// A separate explicitly labeled collection; deliberately not a claimed historical edition.
await put('archive/index.md','# Archived fixture entry\n\nNo copied content.\n');
const cli=(...args)=>execFileSync(process.execPath,[join(root,'node_modules/lume-docs/src/cli.js'),...args],{cwd:root,encoding:'utf8'});
assert.equal(cli('--version').trim(),fixed?'0.32.3':'0.32.2');
const raw=(port,path,method='GET',host='127.0.0.1:'+port)=>new Promise((res,rej)=>{
    const r=request({host:'127.0.0.1',port,path,method,headers:{Host:host}},response=>{
        let body='';response.on('data',chunk=>body+=chunk);response.on('end',()=>res({status:response.statusCode,body,headers:response.headers}));
    });r.on('error',rej);r.end();
});
const constant='<!doctype html><html lang="en"><title>Page not found</title><h1>Page not found</h1></html>';
const browser=await chromium.launch({executablePath:chrome,chromiumSandbox:true});
const records=[];
try{for(const base of ['/','/project/'])for(const mode of ['single','multi','localized','legacy']){
    const collectionSet=[
        {label:'English <script>label</script>',source:'en',entry:'/en/',lang:'en',search:true},
        {label:'العربية',source:'ar',entry:'/ar/',lang:'ar',dir:'rtl',search:'body',...(mode==='localized'?{messages:{pageNotFound:'الصفحة غير موجودة',back:'العودة إلى الوثائق',search:'بحث'}}:{})},
        {label:'Archived fixture',source:'archive',entry:'/archive/',lang:'en',search:false,noindex:true}
    ];
    const entry=mode==='single'?'/':mode==='localized'?'/ar/':'/en/';
    const cfg={base,siteUrl:'https://example.test'+base,sitemap:true,entry,search:true,...(mode==='single'?{source:'en'}:{collections:collectionSet}),...(mode==='legacy'?{legacySpa:true}:{}),redirects:{'/old-types/':entry}};
    await put('lume.config.mjs','export default '+JSON.stringify(cfg)+'\n');cli('check');cli('build');
    const generated=await readFile(join(root,'dist-docs/404.html'),'utf8');
    const reserve=createServer();await new Promise(r=>reserve.listen(0,'127.0.0.1',r));const port=reserve.address().port;await new Promise(r=>reserve.close(r));
    const server=spawn(process.execPath,[join(root,'node_modules/lume-docs/src/cli.js'),'preview',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
    let output='';server.stdout.on('data',b=>output+=b);
    try{
        const deadline=Date.now()+10000;while(!output.includes('Preview:')){assert(server.exitCode===null&&Date.now()<deadline);await new Promise(r=>setTimeout(r,30))}
        const origin='http://127.0.0.1:'+port,paths=['deep/missing/','ar/deeper/missing/','archive/removed/','%3Cscript%3E?private=DO_NOT_REFLECT'];
        for(const p of paths){
            const missing=await raw(port,base+p),head=await raw(port,base+p,'HEAD');
            assert.equal(missing.status,404);assert.equal(head.status,404);assert.equal(head.body,'');for(const key of ['content-type','cache-control','x-content-type-options'])assert.equal(head.headers[key],missing.headers[key]);
            assert.equal(missing.headers['content-type'],'text/html; charset=utf-8');assert.equal(missing.headers['cache-control'],'no-store');assert.equal(missing.headers['x-content-type-options'],'nosniff');
            assert.equal(missing.body,fixed||mode==='localized'||mode==='legacy'?generated:constant);
            assert(!missing.body.includes('DO_NOT_REFLECT'));
        }
        assert.equal((await raw(port,base+'404.html')).body,generated);assert.equal((await raw(port,base+'404.html')).status,200);
        const invalid=[await raw(port,base+'%2foutside'),await raw(port,base+'%5coutside'),await raw(port,base+'%2e%2e/sentinel'),await raw(port,base+'%00bad'),await raw(port,base+'%zz'),await raw(port,base+'.lume-docs-output'),await raw(port,base+'missing/','POST'),await raw(port,base+'missing/','GET','other.invalid')];
        if(base!=='/')invalid.push(await raw(port,'/elsewhere/'));
        for(const r of invalid){assert.equal(r.status,404);assert.equal(r.body,constant)}
        const ctx=await browser.newContext({viewport:{width:320,height:800},javaScriptEnabled:false});
        try{
            const p=await ctx.newPage(),target=origin+base+'deep/missing/';
            assert.equal((await p.goto(target)).status(),404);
            assert.equal(p.url(),target);
            const recovery=fixed||mode==='localized'||mode==='legacy';
            const links=await p.locator('main a').evaluateAll(a=>a.map(el=>({href:el.getAttribute('href'),text:el.textContent,lang:el.getAttribute('lang'),dir:el.getAttribute('dir')})));
            assert.equal(links.length>0,recovery);
            if(recovery){
                assert.equal(links[0].href,base.slice(0,-1)+entry);
                assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
                if(fixed&&mode!=='legacy'){
                    assert(links.some(l=>l.href===base.slice(0,-1)+entry+'_search/'));
                    assert.equal(await p.locator('script').count(),0);
                    assert.equal(await p.locator('meta[name=robots]').getAttribute('content'),'noindex');
                    assert.equal(await p.locator('link[rel=canonical]').count(),0);
                    assert.equal(await p.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content'),"default-src 'none'; base-uri 'none'; form-action 'none'");
                    if(mode!=='single'){
                        assert(links.some(l=>l.href===base+'ar/'&&l.text==='العربية'));
                        assert(links.some(l=>l.href===base+'en/'&&l.text==='English <script>label</script>'));
                        assert(links.some(l=>l.href===base+'archive/'));
                        const ar=links.find(l=>l.href===base+'ar/'&&l.text==='العربية');
                        assert.equal(ar.lang,mode==='localized'?null:'ar');
                        assert.equal(ar.dir,mode==='localized'?null:'rtl');
                    }
                    for(const l of links)assert.equal((await raw(port,l.href)).status,200,l.href);
                }
                if(mode==='localized')assert.equal(await p.locator('html').getAttribute('dir'),'rtl');
                const first=p.locator('main a').first();await first.focus();await Promise.all([p.waitForURL(origin+links[0].href),p.keyboard.press('Enter')]);
                assert.equal((await raw(port,links[0].href)).status,200);
                if(fixed&&mode!=='legacy'){
                    await p.goto(target);const search=p.locator('main a').filter({hasText:mode==='localized'?'بحث':'Search'}).first();
                    const href=await search.getAttribute('href');await search.focus();await Promise.all([p.waitForURL(origin+href),p.keyboard.press('Enter')]);
                    assert.equal(await p.locator('main input').count(),1);
                    if(mode!=='single'){
                        await p.goto(target);
                        const archive=p.locator('main a').filter({hasText:'Archived fixture'});
                        const href=await archive.getAttribute('href');await archive.focus();
                        await Promise.all([p.waitForURL(origin+href),p.keyboard.press('Enter')]);
                        assert.equal((await raw(port,href)).status,200);
                    }
                }
            }
            records.push({base,mode,visibleRecoveryLinks:links.length,recovery,staticNoindex:generated.includes('name="robots"')});
        }finally{await ctx.close()}
        const file=join(root,'dist-docs/404.html'),sentinel=join(root,'sentinel.txt');
        await put('sentinel.txt','PRIVATE_SENTINEL');
        await rm(file);assert.equal((await raw(port,base+'missing/')).body,constant);await symlink(sentinel,file);
        for(const p of ['404.html','missing/']){const r=await raw(port,base+p);assert.equal(r.status,404);assert.equal(r.body,constant);}
        await rm(file);await writeFile(file,generated);
        await writeFile(join(root,'dist-docs/.lume-docs-output'),'not-owned');
        const blocked=await raw(port,base+'missing/');assert.equal(blocked.status,404);assert.equal(blocked.body,constant);
        await writeFile(join(root,'dist-docs/.lume-docs-output'),'lume-docs\n');
    }finally{if(server.exitCode===null)await new Promise(r=>{server.once('exit',r);server.kill()})}
}}
finally{await browser.close()}
console.log(JSON.stringify(records,null,2));
