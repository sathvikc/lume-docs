import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,mkdir,readFile,writeFile,rm,rename } from 'node:fs/promises';
import { createServer,request } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import { revisionHeader,refreshPage } from '../src/preview-refresh.js';
import { build } from '../src/index.js';

const cli=fileURLToPath(new URL('../src/cli.js',import.meta.url));
const marker='<script data-lume-preview-refresh>';
const strip=s=>s.replace(/<script data-lume-preview-refresh>[\s\S]*?<\/script>\n/,'');
async function port(){
    const s=createServer();s.listen(0,'127.0.0.1');await once(s,'listening');
    const p=s.address().port;await new Promise(r=>s.close(r));return p;
}
async function start(root,p,watch){
    const child=spawn(process.execPath,[cli,'preview',String(p),...(watch?['--watch']:[])],{cwd:root,stdio:['ignore','pipe','pipe']});
    let logs='';child.stdout.on('data',s=>logs+=s);child.stderr.on('data',s=>logs+=s);
    const until=async predicate=>{
        const deadline=Date.now()+15000;
        while(Date.now()<deadline){
            if(predicate(logs))return;
            if(child.exitCode!==null)throw Error(logs);
            await new Promise(r=>setTimeout(r,100));
        }throw Error('Preview timeout: '+logs);
    };
    const stop=async()=>{if(child.exitCode===null&&child.signalCode===null){child.kill();await once(child,'exit');}};
    try{await until(s=>s.includes('Preview: http://127.0.0.1:'));}catch(e){await stop();throw e;}
    return {until,stop};
}
function raw(p,method,url,host='127.0.0.1:'+p){
    return new Promise((resolve,reject)=>{
        const r=request({host:'127.0.0.1',port:p,path:url,method,headers:{Host:host}},res=>{
            const chunks=[];res.on('data',b=>chunks.push(b));res.on('end',()=>resolve({status:res.statusCode,revision:res.headers[revisionHeader.toLowerCase()],text:Buffer.concat(chunks).toString()}));
        });r.on('error',reject);r.end();
    });
}
test('watch revisions follow committed builds; ordinary preview and strict HTML remain unchanged',async t=>{
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-refresh-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    await mkdir(path.join(root,'docs'));
    const cfg={base:'/pkg/',search:true,redirects:{'/old/':'/'},navigation:[{title:'Docs',pages:[{file:'index.md'},{file:'demo.md',trustedDemo:{title:'Demo',markup:'<button>Test</button>',stylesheet:'button { color: red }',script:'document.querySelector("button").disabled=false;'}}]}]};
    await writeFile(path.join(root,'lume.config.mjs'),'export default '+JSON.stringify(cfg));
    await writeFile(path.join(root,'docs/index.md'),'# Reading\n\n## A section\n\n[Demo](demo.md)\n\n<script>doNotRun()</script>');
    await writeFile(path.join(root,'docs/demo.md'),'# Demo');
    await build(cfg,root);
    const disk=relative=>readFile(path.join(root,'dist-docs',relative),'utf8');
    const original=await disk('index.html');
    const p=await port(), ordinary=await start(root,p,false);
    try {
        const page=await raw(p,'GET','/pkg/'), head=await raw(p,'HEAD','/pkg/');
        assert.equal(page.text,original);assert.equal(page.revision,undefined);assert.equal(head.revision,undefined);
    }finally{await ordinary.stop();}
    const watched=await start(root,p,true);t.after(watched.stop);
    const first=await raw(p,'GET','/pkg/'), head=await raw(p,'HEAD','/pkg/');
    assert.match(first.revision,/^[a-f0-9]{64}$/);assert.equal(head.revision,first.revision);assert.equal(head.text,'');
    assert.equal(strip(first.text),original);assert.equal((first.text.match(/<script data-lume-preview-refresh>/g)??[]).length,1);
    assert.doesNotMatch(first.text,/doNotRun\(\)/);
    assert.equal(await disk('index.html'),original);
    for(const [url,file] of [['/pkg/_search/','_search/index.html'],['/pkg/demo/','demo/index.html'],['/pkg/old/','old/index.html'],['/pkg/missing/','404.html']]){
        const page=await raw(p,'GET',url);
        assert.equal(page.text,await disk(file));assert.ok(!page.text.includes(marker));
    }
    for(const [method,url,host] of [['GET','/pkg/','example.invalid'],['HEAD','/pkg/','example.invalid'],['POST','/pkg/'],['HEAD','/outside/'],['HEAD','/pkg/../secret'],['HEAD','/pkg/%2e%2e/secret'],['HEAD','/pkg/a%2fb']]){
        const response=await raw(p,method,url,host);
        assert.equal(response.status,404);assert.equal(response.revision,undefined);assert.ok(!response.text.includes(marker));
    }
    assert.equal((await raw(p,'HEAD','/pkg/_lume/site.css')).revision,undefined);
    assert.equal((await raw(p,'HEAD','/pkg/?query=preview')).revision,first.revision);
    await writeFile(path.join(root,'docs/index.md'),'# Broken\n\n[Missing](missing.md)');
    await watched.until(s=>s.includes('Preview rebuild failed'));
    assert.equal((await raw(p,'HEAD','/pkg/')).revision,first.revision);
    assert.equal((await raw(p,'GET','/pkg/')).text,first.text);
    assert.equal(await disk('index.html'),original);
    await writeFile(path.join(root,'docs/index.md'),'# Corrected\n\n## A section\n\n[Demo](demo.md)');
    await watched.until(s=>s.match(/Preview rebuilt/g)?.length===2);
    const next=await raw(p,'GET','/pkg/');
    assert.notEqual(next.revision,first.revision);assert.equal(strip(next.text),await disk('index.html'));
    assert.match(next.text,/Corrected/);assert.equal((await raw(p,'HEAD','/pkg/missing/')).revision,next.revision);
    // This separate CLI build changes only config, so the current watcher
    // pauses rather than issuing its own successful-build notification.
    await writeFile(path.join(root,'lume.config.mjs'),'export default '+JSON.stringify({...cfg,title:'External title'}));
    await watched.until(s=>s.includes('Configuration changed'));
    const external=spawn(process.execPath,[cli,'build'],{cwd:root,stdio:'ignore'});
    const [code]=await once(external,'exit');assert.equal(code,0);
    const externalPage=await raw(p,'GET','/pkg/');
    assert.notEqual(externalPage.revision,next.revision);assert.match(externalPage.text,/External title/);
    assert.equal(strip(externalPage.text),await disk('index.html'));
    await rename(path.join(root,'dist-docs'),path.join(root,'saved-output'));
    await mkdir(path.join(root,'dist-docs'));await writeFile(path.join(root,'dist-docs/index.html'),'UNOWNED');
    const blocked=await raw(p,'GET','/pkg/');
    assert.equal(blocked.status,404);assert.equal(blocked.revision,undefined);assert.doesNotMatch(blocked.text,/UNOWNED|data-lume-preview-refresh/);
    assert.equal((await raw(p,'HEAD','/pkg/')).revision,undefined);
});
test('response decorator fails closed on strict, invalid or non-reading HTML',()=>{
    const normal=Buffer.from('<body><article>Reading</article></body>\n</html>');
    assert.equal(refreshPage(normal,'</script><script>evil()</script>'),normal);
    for(const html of ['<body>ordinary</body>\n</html>','<meta http-equiv="Content-Security-Policy" content="default-src none"><article>Reading</article></body>\n</html>','<article>no closing tag</article>']){
        const data=Buffer.from(html);assert.equal(refreshPage(data,'a'.repeat(64)),data);
    }
});
