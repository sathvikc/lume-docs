import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {build,check} from '../src/index.js';

async function fixture(t){
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-link-diagnostics-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    await mkdir(path.join(root,'docs','guide'),{recursive:true});
    const put=(file,text)=>writeFile(path.join(root,file),text);
    await put('docs/index.md','# Home\n\n[Valid](guide/setup.md#current)');
    await put('docs/guide/setup.md','# Setup\n\n## Current\n\nText.');
    await put('docs/image.png','fixture');
    await put('docs/notes.txt','fixture');
    return {root,put};
}
const rejectMessage=async(run,expected)=>{
    await assert.rejects(run,error=>{assert.equal(error.message,expected);return true;});
};
test('actual source usage line and column survive frontmatter, references and nested Markdown',async t=>{
    const {root,put}=await fixture(t);
    const header=['---','title: Home','---','','# Home',''];
    const cases=[
        {lines:['Read [missing](guide/setup.md#old).'],at:[7,6],url:'guide/setup.md#old'},
        {lines:['- Read [missing][ref]','','[ref]: guide/setup.md#old'],at:[7,8],url:'guide/setup.md#old'},
        {lines:['> [!NOTE]','>','> Read [missing](guide/setup.md#old).'],at:[9,8],url:'guide/setup.md#old'},
        {lines:['<details>','<summary>Details</summary>','','Read [missing](guide/setup.md#old).','','</details>'],at:[10,6],url:'guide/setup.md#old'},
        {lines:['Text before ![missing](missing.png).'],at:[7,13],url:'missing.png',reason:'image target not found'},
        {lines:['[Bad](#not-an-alias)'],at:[7,1],url:'#not-an-alias'},
        {lines:['[First](guide/setup.md#old) and [Second](guide/setup.md#old)'],at:[7,1],url:'guide/setup.md#old'}
    ];
    for(const mode of ['safe','github'])for(const newline of ['\n','\r\n']){
        const cfg={frontmatter:true,headingIds:mode,callouts:true,headingAliases:{'guide/setup.md':{'older':'current'}}};
        await put('docs/index.md',header.join(newline)+newline+'[Older](guide/setup.md#older)');
        await build(cfg,root);
        const previous=await readFile(path.join(root,'dist-docs/index.html'));
        for(const {lines,at,url,reason='heading fragment not found in target page'} of cases){
            await put('docs/index.md','\uFEFF'+[...header,...lines].join(newline));
            const expected='Broken or unsafe URL in index.md:'+at.join(':')+': '+url+' ('+reason+')';
            await rejectMessage(check(cfg,root),expected);
            await rejectMessage(build(cfg,root),expected);
            assert.deepEqual(await readFile(path.join(root,'dist-docs/index.html')),previous);
        }
    }
});
test('diagnostics distinguish link failures without echoing query values or user info',async t=>{
    const {root,put}=await fixture(t);
    const cases=[
        ['[x](missing.md)','missing.md','page or asset target not found'],
        ['[x](../private.md)','../private.md','path climbs above the source directory'],
        ['[x](guide%2fsetup.md)','guide%2fsetup.md','encoded path separators are not supported'],
        ['[x](guide/setup.md#%FF)','guide/setup.md#%FF','invalid path or fragment encoding'],
        ['[x](guide/setup.md?token=sample-secret#current)','guide/setup.md?[query omitted]#current','query strings are not supported in local links'],
        ['[x](javascript:alert%281%29)','(URL unavailable)','missing URL or removed by sanitizer'],
        ['[x](//example.invalid/path)','//example.invalid/path','protocol-relative URLs are not supported'],
        ['[x](https:/example.invalid)','https:/example.invalid','unsupported or malformed external URL'],
        ['![x](https://sample-user:sample-secret@example.invalid/a.png)','(destination with @ omitted)','external images are not supported'],
        ['![x](notes.txt)','notes.txt','unsupported image type'],
        ['![x](image.png#crop)','image.png#crop','image fragments are not supported'],
        ['[x](notes.txt#section)','notes.txt#section','asset fragments are not supported'],
        ['[x](https://github.com/owner/project/blob/main/guide/setup.md#%FF)','https://github.com/owner/project/blob/main/guide/setup.md#%FF','invalid pinned source path or fragment']
    ];
    const cfg={githubSource:{repository:'owner/project',commit:'a'.repeat(40),refs:['main']}};
    for(const [markdown,destination,reason] of cases){
        await put('docs/index.md','# Home\n\n'+markdown);
        await rejectMessage(check(cfg,root),'Broken or unsafe URL in index.md:3:1: '+destination+' ('+reason+')');
    }
});
test('generated frontmatter links report exact field names, not invented source positions',async t=>{
    const {root,put}=await fixture(t);
    const inputs=[
        {body:'hero:\n  actions:\n    - text: OK\n      link: guide/setup.md#current\n    - text: Broken\n      link: missing.md',field:'hero.actions[1].link',url:'missing.md',reason:'page or asset target not found'},
        {body:'features:\n  - title: Broken\n    link: "guide/setup.md?token=sample-secret"',field:'features[0].link',url:'guide/setup.md?[query omitted]',reason:'query strings are not supported in local links'},
        {body:'hero:\n  actions:\n    - text: Broken\n      link: "https:/sample-user:sample-secret@example.invalid"',field:'hero.actions[0].link',url:'(destination with @ omitted)',reason:'unsupported or malformed external URL'},
        {body:'features:\n  - title: Broken\n    link: "bad\\u001b[31m.md"',field:'features[0].link',url:'bad\\u001b[31m.md',reason:'invalid URL syntax'}
    ];
    for(const {body,field,url,reason} of inputs){
        await put('docs/index.md','---\nlayout: home\n'+body+'\n---\n# Home\n');
        await rejectMessage(check({frontmatter:true},root),'Broken or unsafe URL in index.md (frontmatter '+field+'): '+url+' ('+reason+')');
    }
});
test('collection labels identify the actual version, and controls cannot inject raw log lines',async t=>{
    const {root,put}=await fixture(t);
    await mkdir(path.join(root,'history'));
    await put('history/index.md','# History\n\n[Missing](#past)');
    const cfg={entry:'/current/',collections:[{label:'Current',entry:'/current/',source:'docs'},{label:'Archived\n\u001b[31m',entry:'/old/',source:'history'}]};
    await rejectMessage(check(cfg,root),'Broken or unsafe URL in Archived\\u000a\\u001b[31m index.md:3:1: #past (heading fragment not found in target page)');
});

test('long link errors are bounded and collection labels cannot emit astral format controls', async t => {
    const { root, put } = await fixture(t);
    const special = String.fromCodePoint(0xe0001);
    await mkdir(path.join(root,'old'));
    await put('old/index.md','# Old guide\n\n[Broken](' + 'a'.repeat(250) + '.md)');
    const collections = [
        { label: 'Current', source: 'docs', entry: '/' },
        { label: 'Archive' + special, source: 'old', entry: '/old/' }
    ];
    await assert.rejects(check({ collections }, root), error => {
        assert.match(error.message, /Archive\\u\{e0001\} index\.md/);
        assert.equal(error.message.includes(special), false);
        assert.ok(error.message.includes('a'.repeat(240) + '…'));
        assert.equal(error.message.includes('a'.repeat(241)), false);
        return true;
    });
});

test('malformed external destinations produce a useful link diagnostic',async t=>{
    const {root,put}=await fixture(t);
    await put('docs/index.md','# Home\n\n[Broken external](https://example.invalid:99999/guide/)');
    await assert.rejects(check({},root),/invalid external URL/);
    await put('docs/index.md','# Home\n\n[Valid external](https://example.invalid/guide/)');
    assert.equal((await check({},root)).pages,2);
});
