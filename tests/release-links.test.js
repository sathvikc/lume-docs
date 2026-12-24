import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {build,check} from '../src/index.js';

test('split notes can preserve prior public IDs and map omitted pinned source links to a local collection',async t=>{
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-release-links-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    await mkdir(path.join(root,'version','docs'),{recursive:true});
    await mkdir(path.join(root,'notes'));
    const put=(file,text)=>writeFile(path.join(root,file),text);
    const body='# Docs\n\n[Notes](../CHANGELOG.md#added-8)\n\n[Raw notes](https://github.com/owner/project/blob/v1/CHANGELOG.md#added-8)\n\n[License](../LICENSE)';
    await put('version/docs/index.md',body);
    await put('notes/index.md','# Older releases\n\n## Added\n\nEarlier change.\n\n## Added\n\nAnother change.\n\n[Old anchor](#added-8)');
    const githubSource={repository:'owner/project',commit:'a'.repeat(40),refs:['v1'],externalFiles:['LICENSE'],localRoutes:{'CHANGELOG.md':'/changelog/older/'}};
    const config={base:'/pkg/',entry:'/docs/',headingIds:'github',siteUrl:'https://example.invalid/pkg/',sitemap:true,collections:[
        {label:'v1',source:'version',entry:'/docs/',githubSource,navigation:[{title:'Docs',pages:[{file:'docs/index.md',route:'/docs/'}]}]},
        {label:'Notes',source:'notes',entry:'/changelog/older/',versioned:false,navigation:[{title:'Notes',pages:[{file:'index.md',headingOverrides:{added:'added-8','added-1':'added-9'}}]}]}
    ]};
    await build(config,root);
    const docs=await readFile(path.join(root,'dist-docs/docs/index.html'),'utf8');
    const notes=await readFile(path.join(root,'dist-docs/changelog/older/index.html'),'utf8');
    assert.equal([...docs.matchAll(/href="\/pkg\/changelog\/older\/#added-8"/g)].length,2);
    assert.match(docs,/https:\/\/github\.com\/owner\/project\/blob\/a{40}\/LICENSE/);
    assert.match(notes,/<h2 id="added-8">Added<\/h2>/);assert.match(notes,/<h2 id="added-9">Added<\/h2>/);
    assert.match(notes,/href="\/pkg\/changelog\/older\/#added-8"/);
    assert.doesNotMatch(notes,/id="added(?:-1)?"/);assert.doesNotMatch(notes,/aria-label="Documentation versions"/);
    const invalidOverrides=[{added:'added-1'},{missing:'added-8'},{added:'user-content-fn-x'},{added:'<script>'},{added:'footnote-label'},null,[]];
    for(const overrides of invalidOverrides){
        const cfg=structuredClone(config);cfg.collections[1].navigation[0].pages[0].headingOverrides=overrides;
        await assert.rejects(check(cfg,root),/headingOverrides|Duplicate ID/);
    }
    const safe=structuredClone(config);safe.collections[1].headingIds='safe';await assert.rejects(check(safe,root),/headingOverrides/);
    for(const routes of [{'../CHANGELOG.md':'/changelog/older/'},{'CHANGELOG.md':'https://example.invalid/'},{'CHANGELOG.md':'/missing/'},{'docs/index.md':'/changelog/older/'},{LICENSE:'/changelog/older/'},null,[]]){
        const cfg=structuredClone(config);cfg.collections[0].githubSource.localRoutes=routes;
        await assert.rejects(check(cfg,root),/localRoutes/);
    }
    await put('version/docs/index.md','# Docs\n\n[Missing](../CHANGELOG.md#missing)');
    await assert.rejects(check(config,root),/Broken or unsafe URL/);
    assert.equal(await readFile(path.join(root,'dist-docs/docs/index.html'),'utf8'),docs);
});
