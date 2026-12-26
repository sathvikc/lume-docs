import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,lstat,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {build,check} from '../src/index.js';

async function fixture(t){
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-all-links-unit-'));t.after(()=>rm(root,{recursive:true,force:true}));
    await mkdir(path.join(root,'docs'));await mkdir(path.join(root,'old'));
    const put=(file,text)=>writeFile(path.join(root,file),text);
    await put('docs/index.md','# Home\n');await put('docs/guide.md','# Guide\n\n## Current\n');await put('old/index.md','# Old\n');
    const config={base:'/pkg/',entry:'/current/',collections:[{label:'Current',source:'docs',entry:'/current/'},{label:'Archived\n\u001b[31m',source:'old',entry:'/old/',noindex:true}]};
    return {root,put,config,read:()=>readFile(path.join(root,'dist-docs/current/index.html'),'utf8')};
}
test('opt-in reports exact independent link errors in ordinary traversal order and preserves last-good',async t=>{
    const {root,put,config,read}=await fixture(t);
    await build(config,root);const before=await read();
    await put('docs/index.md','# Home\n\n[Missing](missing.md)\n\n[Query](guide.md?token=sample-secret#current)\n\n[Reference][ref]\n\n[ref]: guide.md#missing\n');
    await put('old/index.md','# Old\n\n![Remote](https://sample-user:sample-secret@example.invalid/a.png)\n\n[Unsafe](javascript:alert%281%29)');
    const expected=[
        'Broken or unsafe URL in Current index.md:3:1: missing.md (page or asset target not found)',
        'Broken or unsafe URL in Current index.md:5:1: guide.md?[query omitted]#current (query strings are not supported in local links)',
        'Broken or unsafe URL in Current index.md:7:1: guide.md#missing (heading fragment not found in target page)',
        'Broken or unsafe URL in Archived\\u000a\\u001b[31m index.md:3:1: (destination with @ omitted) (external images are not supported)',
        'Broken or unsafe URL in Archived\\u000a\\u001b[31m index.md:5:1: (URL unavailable) (missing URL or removed by sanitizer)'
    ];
    for(const run of [()=>check(config,root),()=>check(config,root,{allLinks:false}),()=>build(config,root)])await assert.rejects(run,error=>{
        assert.equal(error.constructor,Error);assert.equal(error.message,expected[0]);return true;
    });
    for(let i=0;i<2;i++)await assert.rejects(check(config,root,{allLinks:true}),error=>{
        assert.ok(error instanceof AggregateError);assert.deepEqual(error.errors.map(e=>e.message),expected);
        assert.equal(error.message,'5 link/image validation errors. Remaining validation stopped.\n'+expected.join('\n'));
        assert.doesNotMatch(error.message,/sample-secret|sample-user/);return true;
    });
    assert.equal(await read(),before);
});
test('diagnostic limit is exact, bounded, and check never creates output',async t=>{
    const {root,put}=await fixture(t);
    const markdown=n=>'# Home\n\n'+Array.from({length:n},(_,i)=>'[Link](missing-'+i+'.md)').join('\n\n');
    for(const n of [100,103]){
        await put('docs/index.md',markdown(n));
        await assert.rejects(check({},root,{allLinks:true}),error=>{
            assert.ok(error instanceof AggregateError);assert.equal(error.errors.length,100);
            assert.match(error.errors[0].message,/missing-0\.md/);assert.match(error.errors[99].message,/missing-99\.md/);
            assert.equal(error.message.includes('more exist'),n>100);assert.doesNotMatch(error.message,/missing-100\.md/);return true;
        });
        await assert.rejects(lstat(path.join(root,'dist-docs')),e=>e.code==='ENOENT');
    }
    await put('docs/index.md','# Home\n');assert.deepEqual(await check({},root,{allLinks:true}),{pages:2,assets:0});
    await assert.rejects(lstat(path.join(root,'dist-docs')),e=>e.code==='ENOENT');
});
test('prerequisite and subsequent non-link failures remain fatal; unused declared exceptions do not mask URL errors',async t=>{
    const {root,put}=await fixture(t);
    await put('docs/index.md','# Home\n\n[Missing](missing.md)');
    await put('docs/guide.md','---\ntitle: Unclosed\n# Guide');
    await assert.rejects(check({frontmatter:true},root,{allLinks:true}),error=>{
        assert.equal(error.constructor,Error);assert.match(error.message,/Invalid frontmatter/);return true;
    });
    await put('docs/guide.md','# Guide\n');
    const config={githubSource:{repository:'owner/repo',commit:'a'.repeat(40)},unavailableLinks:[{file:'index.md',href:'unused.md'}]};
    await assert.rejects(check(config,root,{allLinks:true}),error=>{
        assert.ok(error instanceof AggregateError);assert.equal(error.errors.length,1);assert.match(error.errors[0].message,/missing\.md/);return true;
    });
    await put('docs/index.md','# Home\n');
    await assert.rejects(check(config,root,{allLinks:true}),/Unused unavailable link/);
    await assert.rejects(check({redirects:{'/old/':'/missing/'}},root,{allLinks:true}),error=>{
        assert.equal(error.constructor,Error);assert.match(error.message,/redirect/i);return true;
    });
    for(const options of [null,[],true,{allLinks:1},{unknown:true}])await assert.rejects(check({},root,options),/check options/);
});
test('CLI all-links is explicit and cannot be used by a writing build command',async t=>{
    const {root,put}=await fixture(t);
    await put('docs/index.md','# Home\n\n[One](one.md) [Two](two.md)');
    const cli=fileURLToPath(new URL('../src/cli.js',import.meta.url)),run=(...args)=>spawnSync(process.execPath,[cli,...args],{cwd:root,encoding:'utf8'});
    const grouped=run('check','--all-links');assert.equal(grouped.status,1);assert.match(grouped.stderr,/2 link\/image validation errors/);assert.match(grouped.stderr,/one\.md/);assert.match(grouped.stderr,/two\.md/);
    const first=run('check');assert.equal(first.status,1);assert.match(first.stderr,/one\.md/);assert.doesNotMatch(first.stderr,/two\.md/);
    const wrong=run('build','--all-links');assert.equal(wrong.status,1);assert.match(wrong.stderr,/Usage:/);
    assert.equal(run('check','--all-links','--all-links').status,1);
    await assert.rejects(lstat(path.join(root,'dist-docs')),e=>e.code==='ENOENT');
});
