import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,readdir,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {build,check} from '../src/index.js';

test('copy code is opt-in, scoped to rendered code and never injected into trusted demo pages',async t=>{
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-copy-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    await mkdir(path.join(root,'docs'));
    await writeFile(path.join(root,'docs/index.md'),'# Code\n\nInline `sample`.\n\n```js\nconst value = "<script>";\n```\n');
    await writeFile(path.join(root,'docs/empty.md'),'# No block\n\nInline `sample`.\n');
    await writeFile(path.join(root,'docs/demo.md'),'# Demo\n\n```js\nconst value=1;\n```\n');
    const demo={title:'Demo',markup:'<p>Demo</p>',stylesheet:'p{color:green}',script:'document.title="Demo"'};
    const cfg={base:'/project/',lang:'ar',dir:'rtl',navigation:[{title:'Docs',pages:[{file:'index.md'},{file:'empty.md'},{file:'demo.md',trustedDemo:demo}]}]};
    const read=f=>readFile(path.join(root,'dist-docs',f),'utf8');
    await build(cfg,root);
    const plain=await read('index.html'),empty=await read('empty/index.html'),isolated=await read('demo/index.html');
    await assert.rejects(read('_lume/copy-code.js'),{code:'ENOENT'});
    await build({...cfg,theme:{copyCode:false}},root);assert.equal(await read('index.html'),plain);
    await build({...cfg,theme:{copyCode:true}},root);
    const enhanced=await read('index.html');
    assert.match(enhanced,/<script defer src="\/project\/_lume\/copy-code.js" data-copy-messages="/);
    assert.match(enhanced,/href="\/project\/_lume\/copy-code.css"/);
    assert.match(enhanced,/<pre tabindex="0" dir="ltr"><code class="language-js">/);
    assert.equal(await read('empty/index.html'),empty);
    assert.equal(await read('demo/index.html'),isolated);
    assert.doesNotMatch(enhanced,/<button|role="status"/); // dynamic only
    assert.match(await read('_lume/copy-code.js'),/navigator\.clipboard\.writeText\(code\.textContent\)/);
    assert.doesNotMatch(await read('_lume/copy-code.js'),/readText|execCommand|localStorage|fetch\(/);
    await assert.rejects(check({...cfg,theme:{copyCode:'yes'}},root),/theme.copyCode must be true or false/);
    await assert.rejects(check({...cfg,theme:{copyCode:true},messages:{copyCode:'{unknown}'}},root),/cannot contain placeholders/);
    await build({...cfg,theme:{copyCode:false}},root);
    assert.equal(await read('index.html'),plain);
    await assert.rejects(read('_lume/copy-code.js'),{code:'ENOENT'});
});
