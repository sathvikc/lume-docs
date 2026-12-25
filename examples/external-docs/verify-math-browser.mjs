// Run after verify-math.py, against the same disposable installed consumer.
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {readFile,writeFile,unlink,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'node:net';
import {createHash} from 'node:crypto';
const [root,chrome,playwright]=process.argv.slice(2).map(p=>resolve(p));
const {chromium}=await import(pathToFileURL(playwright));
const browser=await chromium.launch({executablePath:chrome,chromiumSandbox:true});
const cli=join(root,'node_modules/lume-docs/src/cli.js');
const config=join(root,'lume.config.mjs');
const output=join(root,'dist-docs');
const artifacts=join(root,'math-receipts');
await mkdir(artifacts,{recursive:true});
let contexts=0,pdfs=0,requests=0;
const hash=data=>createHash('sha256').update(data).digest('hex');
const read=path=>readFile(join(output,path));
try{
    for(const base of ['/','/project/']){
        const label=base==='/'?'root':'project';
        const cfg={base,collections:[
            {source:'math-en',entry:'/en/',label:'English',lang:'en'},
            {source:'math-rtl',entry:'/rtl/',label:'RTL stress',lang:'en',dir:'rtl'},
        ]};
        await writeFile(config,'export default '+JSON.stringify(cfg),{flag:'wx'});
        const childEnv={cwd:root,encoding:'utf8'};
        execFileSync(process.execPath,[cli,'build'],childEnv);
        const receipt=JSON.parse(await readFile(join(root,label+'-receipt.json'),'utf8'));
        for(const [path,expected] of Object.entries(receipt))assert.equal(hash(await read(path)),expected);
        const reserve=createServer();await new Promise(r=>reserve.listen(0,'127.0.0.1',r));const port=reserve.address().port;await new Promise(r=>reserve.close(r));
        const child=spawn(process.execPath,[cli,'preview',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
        let log='';child.stdout.on('data',b=>log+=b);
        try{
            const deadline=Date.now()+10000;while(!log.includes('Preview:')){assert(child.exitCode===null&&Date.now()<deadline);await new Promise(r=>setTimeout(r,30))}
            const origin='http://127.0.0.1:'+port;
            for(const locale of ['en','rtl']){
                const files=[locale+'/index.html',locale+'/baseline/index.html',locale+'/_assets/license.txt',
                    ...Array.from({length:8},(_,i)=>locale+'/_assets/equations/eq-'+(i+1)+'.png')];
                for(const file of files){
                    const url=origin+base+file.replace(/index\.html$/,'');
                    const got=await fetch(url),head=await fetch(url,{method:'HEAD'});
                    assert.equal(got.status,200);assert.equal(head.status,200);
                    assert.equal(got.headers.get('content-type'),head.headers.get('content-type'));
                    if(file.endsWith('.png'))assert.match(got.headers.get('content-type'),/^image\/png/);
                    assert.equal(hash(Buffer.from(await got.arrayBuffer())),receipt[file]);
                    assert.equal((await head.arrayBuffer()).byteLength,0);requests++;
                }
                for(const width of [320,1280])for(const colorScheme of ['light','dark']){
                    const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width,height:900},colorScheme});
                    try{
                        const p=await ctx.newPage(),seen=[];
                        p.on('request',r=>seen.push(r.url()));
                        await p.goto(origin+base+locale+'/');await p.locator('article img').last().scrollIntoViewIfNeeded();
                        assert.equal(await p.locator('article img').count(),8);
                        assert.equal(await p.locator('article pre code').count(),8);
                        assert.equal(await p.locator('article script').count(),0);
                        assert(await p.evaluate(()=>[...document.querySelectorAll('article img')].every(img=>img.complete&&img.naturalWidth>0&&img.alt&&img.getBoundingClientRect().width<=document.documentElement.clientWidth)));
                        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
                        assert.equal(await p.locator('html').getAttribute('lang'),'en');
                        assert.equal(await p.locator('html').getAttribute('dir'),locale==='rtl'?'rtl':null);
                        assert(seen.every(url=>url.startsWith(origin+'/')));
                        if(width===1280&&colorScheme==='dark'){
                            const dest=join(artifacts,label+'-'+locale+'.pdf');
                            await p.pdf({path:dest,format:'A4',printBackground:true});
                            const text=execFileSync('pdftotext',[dest,'-'],{encoding:'utf8'});
                            assert(text.includes('Portable equations')&&text.includes('Equation 8')&&(text.includes('Source:')||text.includes(':Source')));
                            const normalize=value=>value.replace(/\s+/g,' ').trim();
                            for(const formula of await p.locator('article pre code').allTextContents())assert(normalize(text).includes(normalize(formula)));
                            const images=execFileSync('pdfimages',['-list',dest],{encoding:'utf8'});
                            assert(images.split('\n').filter(l=>/^\s*\d+\s+\d+\s+image\s/.test(l)).length>=8);
                            pdfs++;
                        }
                        contexts++;
                    }finally{await ctx.close()}
                }
                // If image loading is unavailable, the same visible source and
                // author-written alternative remain present, without scripts.
                const blocked=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:800}});
                try{
                    await blocked.route('**/*.png',r=>r.abort());
                    const p=await blocked.newPage();await p.goto(origin+base+locale+'/');
                    assert(await p.evaluate(()=>[...document.querySelectorAll('article img')].every(img=>img.naturalWidth===0&&img.alt)));
                    assert.equal(await p.locator('article pre code').count(),8);
                    assert((await p.locator('article pre code').first().textContent()).includes(String.fromCharCode(92)+'partial'));
                }finally{await blocked.close()}
            }
        }finally{
            if(child.exitCode===null)await new Promise(r=>{child.once('exit',r);child.kill()});
            await unlink(config);
        }
    }
}finally{await browser.close()}
console.log(JSON.stringify({contexts,pdfs,getHeadPairs:requests,blockedImageContexts:4},null,2));
