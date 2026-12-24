import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import os from 'node:os';
import {build,check} from '../src/index.js';

test('trusted demos are explicit staged navigation routes; Markdown cannot enable them',async t=>{
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-trusted-demo-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    await mkdir(path.join(root,'content'));
    await writeFile(path.join(root,'content/index.md'),'# Home\n\n[Demo](/demo/)');
    await writeFile(path.join(root,'content/demo.md'),'# Demo\n\n<script>alert(1)</script>\n\n<iframe srcdoc="test"></iframe>\n\nNative fallback.');
    const demo={title:'A "demo"',markup:'<p id="inside">Test & text</p>',stylesheet:'p{color:red}',script:'document.querySelector("#inside").textContent = "works";\r\n'};
    const config={source:'content',navigation:[{title:'Pages',pages:[{file:'index.md',route:'/'},{file:'demo.md',route:'/demo/',trustedDemo:demo}]}]};
    await build(config,root);
    const out=path.join(root,'dist-docs/demo/index.html');
    const html=await readFile(out,'utf8');
    const digest=createHash('sha256').update(demo.script.replace(/\r\n/g,'\n')).digest('base64');
    assert.ok(html.includes('sha256-'+digest));
    assert.match(html,/sandbox="allow-scripts" referrerpolicy="no-referrer"/);
    assert.match(html,/title="A &quot;demo&quot;"/);
    assert.match(html,/srcdoc="&lt;!doctype html/);
    assert.equal((html.match(/<iframe /g)||[]).length,1);
    assert.doesNotMatch(html,/<script>|allow-same-origin|id="inside"/);
    assert.match(html,/Native fallback/);
    const invalid=[null,{}, {...demo,script:'</ScRiPt>'},{...demo,markup:'<meta http-equiv="refresh">'},{...demo,stylesheet:'@import "https://example.invalid/x.css"'},{...demo,extra:true}];
    for(const trustedDemo of invalid){
        const cfg=structuredClone(config);
        cfg.navigation[0].pages[1].trustedDemo=trustedDemo;
        await assert.rejects(build(cfg,root),/trustedDemo/);
    }
    const rootDemo=structuredClone(config);rootDemo.navigation[0].pages[0].trustedDemo=demo;
    await assert.rejects(check(rootDemo,root),/root route/);
    const group=structuredClone(config);group.navigation[0].trustedDemo=demo;
    await assert.rejects(check(group,root),/navigation section/);
    const collision=structuredClone(config);collision.navigation[0].pages[1].route='/';
    await assert.rejects(check(collision,root),/collision|root route/i);
    assert.equal(await readFile(out,'utf8'),html);
    delete config.navigation[0].pages[1].trustedDemo;
    await build(config,root);
    assert.doesNotMatch(await readFile(out,'utf8'),/<iframe|Content-Security-Policy|<script>/);
});
