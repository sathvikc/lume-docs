// Already imported Lume.js 2.8 historical corpus; installed CLI paths.
// Check output parity with and without explicit legacy mode, plus a real
// preserved old route and a controlled missing child in the normal mode.
import assert from 'node:assert/strict';
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync,spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createServer} from 'node:net';
const [root,oldCli,newCli,chrome,playwright]=process.argv.slice(2).map(p=>resolve(p));
const {chromium}=await import(pathToFileURL(playwright));
const file=join(root,'lume.config.mjs'),original=await readFile(file,'utf8');
const cli=(entry,...args)=>execFileSync(process.execPath,[entry,...args],{cwd:root,encoding:'utf8'});
const inventory=async()=>Object.fromEntries(await Promise.all((await readdir(join(root,'dist-docs'),{recursive:true,withFileTypes:true})).filter(e=>e.isFile()).map(async e=>{
    const p=join(e.parentPath,e.name);return [p.slice(join(root,'dist-docs').length+1),createHash('sha256').update(await readFile(p)).digest('hex')];
})));
const browser=await chromium.launch({executablePath:chrome,chromiumSandbox:true});
try{for(const base of ['/','/lume-js/'])for(const legacySpa of [true,false]){
    await writeFile(file,original.replace('"/lume-js/"',JSON.stringify(base)).replace('"legacySpa": true','"legacySpa": '+legacySpa));
    cli(oldCli,'check');cli(oldCli,'build');const a=await inventory();
    cli(newCli,'check');cli(newCli,'build');const b=await inventory();
    assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort());
    const changed=Object.keys(a).filter(k=>a[k]!==b[k]);
    assert.deepEqual(changed,legacySpa?[]:['404.html']);
    assert.equal(Object.keys(a).length,legacySpa?459:458);
    console.log(base,legacySpa,Object.keys(a).length,changed);
    if(legacySpa)continue;
    const redirects=JSON.parse(await readFile(join(root,'dist-docs/redirects.json'),'utf8'));
    const old='/docs/installation/',target=base.slice(0,-1)+'/docs/guides/installation/';
    assert.equal(redirects[old],target); // actual imported legacy alias
    const portServer=createServer();await new Promise(r=>portServer.listen(0,'127.0.0.1',r));const port=portServer.address().port;await new Promise(r=>portServer.close(r));
    const child=spawn(process.execPath,[newCli,'preview',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
    let out='';child.stdout.on('data',b=>out+=b);
    try{
        const deadline=Date.now()+10000;while(!out.includes('Preview:')){assert(child.exitCode===null&&Date.now()<deadline);await new Promise(r=>setTimeout(r,30))}
        const origin='http://127.0.0.1:'+port,missing=origin+base.slice(0,-1)+old+'removed-probe/';
        const ctx=await browser.newContext({viewport:{width:320,height:800},javaScriptEnabled:false});
        try{
            const p=await ctx.newPage();
            assert.equal((await fetch(origin+base.slice(0,-1)+old)).status,200);
            await p.goto(origin+base.slice(0,-1)+old);
            await p.waitForURL(origin+target);
            assert.equal((await p.goto(missing)).status(),404);
            assert.equal(p.url(),missing);assert.equal(await p.locator('script').count(),0);
            const archive=p.locator('main a').filter({hasText:'2.7.0'});
            const href=await archive.getAttribute('href');assert.equal(href,base+'docs/2.7/');
            await archive.focus();await Promise.all([p.waitForURL(origin+href),p.keyboard.press('Enter')]);
            assert.equal((await fetch(origin+href)).status,200);
        }finally{await ctx.close()}
    }finally{if(child.exitCode===null)await new Promise(r=>{child.once('exit',r);child.kill()})}
}}finally{await browser.close();await writeFile(file,original)}
