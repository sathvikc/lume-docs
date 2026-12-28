import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {build,check} from '../src/index.js';
async function fixture(t){
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-highlight-'));t.after(()=>rm(root,{recursive:true,force:true}));
    await mkdir(path.join(root,'docs'));await writeFile(path.join(root,'docs/index.md'),'# Guide\n\nInline `const`.\n\n```js\nconst x = "<script>";\n\n```\n\n```unknown\nplain\n```');
    return root;
}
test('opt-in highlights only language blocks, keeps exact text and safe semantics',async t=>{
    const root=await fixture(t);await build({},root);
    const file=path.join(root,'dist-docs/index.html'),baseline=await readFile(file,'utf8'),calls=[];
    const cfg={theme:{highlightCode:async block=>{
        calls.push(block);assert.ok(Object.isFrozen(block));if(block.language!=='js')return;
        return [{text:block.code.slice(0,5),className:'lume-syntax-keyword'},{text:block.code.slice(5)}];
    }}};
    await build(cfg,root);
    const html=await readFile(file,'utf8');
    assert.deepEqual(calls.map(x=>x.language),['js','unknown']);
    assert.match(html,/<pre tabindex="0" class="lume-highlighted"><code class="language-js"><span class="lume-syntax-keyword">const<\/span>/);
    assert.equal(html.replace(' class="lume-highlighted"','').replace('<span class="lume-syntax-keyword">const</span>','const'),baseline);
    assert.doesNotMatch(html,/<script>/);
});
test('invalid token callbacks fail check/build without replacing last valid output',async t=>{
    const root=await fixture(t);await build({},root);const file=path.join(root,'dist-docs/index.html'),baseline=await readFile(file);
    for(const highlightCode of [true,()=>[],()=>[{text:'lost'}],({code})=>[{text:code,className:'evil" onclick="x'}],({code})=>[{text:code+'extra'}]]){
        await assert.rejects(check({theme:{highlightCode}},root),/highlightCode/);
        await assert.rejects(build({theme:{highlightCode}},root),/highlightCode/);
        assert.deepEqual(await readFile(file),baseline);
    }
});
test('collection can disable inherited highlighting without changing its output',async t=>{
    const root=await fixture(t);await mkdir(path.join(root,'old'));await writeFile(path.join(root,'old/index.md'),'# Old\n\n```js\nx\n```');
    const collections=[{source:'docs',entry:'/docs/',label:'Current'},{source:'old',entry:'/old/',label:'Old',theme:{highlightCode:false}}];
    await build({collections},root);const old=await readFile(path.join(root,'dist-docs/old/index.html'));
    await build({collections,theme:{highlightCode:({code})=>[{text:code,className:'lume-syntax-test'}]}},root);
    assert.deepEqual(await readFile(path.join(root,'dist-docs/old/index.html')),old);
});

test('Unicode scalar boundaries stay intact across colored and plain spans',async t=>{
    const root=await fixture(t);
    await writeFile(path.join(root,'docs/index.md'),'# Unicode\n\n```js\nconst x = "😀漢é é𐍈";\n```');
    const file=path.join(root,'dist-docs/index.html');
    await build({},root);const baseline=await readFile(file,'utf8');
    const whole={theme:{highlightCode:({code})=>Array.from(code,text=>({text,className:'lume-syntax-token'}))}};
    await build(whole,root);
    const valid=await readFile(file,'utf8');
    assert.match(valid,/<span class="lume-syntax-token">😀<\/span>/);
    assert.match(valid,/<span class="lume-syntax-token">𐍈<\/span>/);
    assert.doesNotMatch(valid,/�/);
    assert.equal(valid.replace(' class="lume-highlighted"','').replace(/<span class="lume-syntax-token">|<\/span>/g,''),baseline);
    for(const className of ['lume-syntax-token',undefined]){
        const bad={theme:{highlightCode:({code})=>{
            const offset=code.indexOf('😀')+1;
            return [{text:code.slice(0,offset),className},{text:code.slice(offset),className:'lume-syntax-other'}];
        }}};
        await assert.rejects(check(bad,root),/index\.md \(js\).*splits a Unicode surrogate pair/);
        await assert.rejects(build(bad,root),/complete code point/);
        assert.equal(await readFile(file,'utf8'),valid);
    }
});

test('highlight callbacks explain incomplete tokens and preserve errors thrown as strings', async t => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'lume-highlight-edge-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    await mkdir(path.join(root, 'docs'));
    await writeFile(path.join(root, 'docs/index.md'), '# Sample\n\n```js\nconst value = 1;\n```\n');
    for (const [highlightCode, error] of [
        [({ code }) => [{ text: code.slice(0, 1) }], /Tokens must preserve the exact code text/],
        [() => { throw 'plugin error without an Error object'; }, /index.md \(js\): plugin error without an Error object/],
    ]) await assert.rejects(check({ theme: { highlightCode } }, root), error);
    const built = await check({ theme: { highlightCode: ({ code }) => [{ text: code }] } }, root);
    assert.equal(built.pages, 1);
});

test('an empty fenced block does not call the author highlighter', async t => {
    const root = await fixture(t), calls = [];
    await writeFile(path.join(root, 'docs/index.md'), '# Guide\n\n```js\n```\n\n```js\nconst sample = 1;\n```\n');
    await build({ theme: { highlightCode({ code }) { calls.push(code); } } }, root);
    assert.deepEqual(calls, ['const sample = 1;\n']);
    assert.match(await readFile(path.join(root,'dist-docs/index.html'),'utf8'), /<code class="language-js"><\/code>/);
});
