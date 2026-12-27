import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {contentType} from '../src/content-type.js';
const cli=fileURLToPath(new URL('../src/cli.js',import.meta.url));

test('only supported source asset extensions get case-insensitive MIME lookup',()=>{
    for(const [ext,type] of Object.entries({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',avif:'image/avif',ico:'image/x-icon',pdf:'application/pdf',txt:'text/plain'})){
        assert.equal(contentType('.'+ext),type);assert.equal(contentType('.'+ext.toUpperCase()),type);assert.equal(contentType('.'+ext[0].toUpperCase()+ext.slice(1)),type);
    }
    for(const [ext,type] of Object.entries({html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json',xml:'application/xml'})){
        assert.equal(contentType('.'+ext),type);assert.equal(contentType('.'+ext.toUpperCase()),'application/octet-stream');
    }
    for(const ext of ['.SVG','.svg','.EXE',''])assert.equal(contentType(ext),'application/octet-stream');
});

test('CLI entry points preserve exact asset paths, bytes, HEAD and watched HTML gate',async t=>{
    for(const base of ['/','/project/']){
        const root=await mkdtemp(path.join(os.tmpdir(),'lume-asset-mime-'));t.after(()=>rm(root,{recursive:true,force:true}));
        await mkdir(path.join(root,'docs'));const pdf=Buffer.from('%PDF-1.4\n%%EOF\n'),text=Buffer.from('<script>literal text</script>');
        await writeFile(path.join(root,'docs/index.md'),'# Home\n\n[PDF](Guide.PDF) [Text](Example.TxT)');
        await writeFile(path.join(root,'docs/Guide.PDF'),pdf);await writeFile(path.join(root,'docs/Example.TxT'),text);await writeFile(path.join(root,'lume.config.mjs'),'export default '+JSON.stringify({base}));
        const built=spawnSync(process.execPath,[cli,'build'],{cwd:root,encoding:'utf8',timeout:15000});assert.equal(built.status,0,built.stderr);
        const out=path.join(root,'dist-docs');assert.deepEqual(await readFile(path.join(out,'Guide.PDF')),pdf);assert.deepEqual(await readFile(path.join(out,'Example.TxT')),text);
        for(const mode of ['preview','watch','serve']){
            const sock=createServer();sock.listen(0,'127.0.0.1');await once(sock,'listening');const port=sock.address().port;await new Promise(r=>sock.close(r));
            const origin=`http://127.0.0.1:${port}`;
            const child=spawn(process.execPath,[cli,mode==='serve'?'serve':'preview',String(port),...(mode==='watch'?['--watch']:[])],{cwd:root,stdio:['ignore','pipe','pipe']});let logs='';child.stdout.on('data',d=>logs+=d);child.stderr.on('data',d=>logs+=d);
            try{
                const end=Date.now()+15000;while(!logs.includes(origin+base)&&Date.now()<end&&child.exitCode===null)await new Promise(r=>setTimeout(r,50));assert.ok(logs.includes(origin+base),logs);
                for(const [name,bytes,mime] of [['Guide.PDF',pdf,'application/pdf'],['Example.TxT',text,'text/plain']]){
                    const url=origin+base+name,g=await fetch(url),h=await fetch(url,{method:'HEAD'});assert.equal(g.status,200);assert.equal(h.status,200);assert.equal(g.headers.get('content-type'),mime);assert.equal(h.headers.get('content-type'),mime);assert.equal(g.headers.get('x-content-type-options'),'nosniff');assert.equal(h.headers.get('x-content-type-options'),'nosniff');assert.deepEqual(Buffer.from(await g.arrayBuffer()),bytes);assert.equal((await h.arrayBuffer()).byteLength,0);assert.equal(g.headers.get('x-lume-preview-revision'),null);assert.equal(h.headers.get('x-lume-preview-revision'),null);
                }
                assert.equal((await fetch(origin+base+'guide.pdf')).status,404);
                const page=await fetch(origin+base);assert.equal(page.status,200);assert.equal(Boolean(page.headers.get('x-lume-preview-revision')),mode==='watch');
                assert.equal((await page.text()).includes('data-lume-preview-refresh'),mode==='watch');
                const manual=path.join(out,'Manual.HTML');await writeFile(manual,text);
                const raw=await fetch(origin+base+'Manual.HTML');assert.equal(raw.status,mode==='serve'?404:200);if(mode!=='serve'){assert.equal(raw.headers.get('content-type'),'application/octet-stream');assert.equal(raw.headers.get('x-lume-preview-revision'),null);assert.deepEqual(Buffer.from(await raw.arrayBuffer()),text);}await rm(manual);
            }finally{if(child.exitCode===null&&child.signalCode===null){child.kill();await once(child,'exit');}}
        }
    }
});
