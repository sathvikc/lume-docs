import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {build,check} from '../src/index.js';
import {enableWatchMarkdown,disableWatchMarkdown,watchMarkdown} from '../src/watch-markdown.js';

async function fixture(t){
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-inline-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    await mkdir(path.join(root,'docs'));
    const write=(file,body)=>writeFile(path.join(root,file),body);
    const read=file=>readFile(path.join(root,'dist-docs',file),'utf8');
    return {root,write,read};
}
test('exact opt-in tags retain Markdown phrasing, search, checked links and heading IDs at both bases',async t=>{
    const {root,write,read}=await fixture(t);
    const body='# Key <kbd>Ctrl</kbd>\n\nPress <kbd><kbd>Ctrl</kbd>+<kbd>**C**</kbd></kbd>; 10<sup>31</sup>; CO<sub>2</sub>.\n\n## Key <kbd>Enter</kbd>\n\n[H<sub>2</sub>O](guide.md#steps).\n\n| Key | Unit |\n| - | - |\n| <kbd>[</kbd> | m<sup>2</sup> |\n\n> [!NOTE]\n> <kbd>Enter</kbd>\n';
    await write('docs/index.md',body);await write('docs/guide.md','# Guide\n\n## Steps\n');
    for(const base of ['/','/pkg/']){
        const common={base,search:'body',callouts:true};await build(common,root);
        const old=await read('index.html'),oldSearch=await read('_search/index.html'),oldManifest=await read('manifest.json');
        assert.doesNotMatch(old,/<(?:kbd|sup|sub)>/);
        await build({...common,inlineSemantics:true},root);const html=await read('index.html');
        assert.match(html,/<kbd><kbd>Ctrl<\/kbd>\+<kbd><strong>C<\/strong><\/kbd><\/kbd>/);
        assert.match(html,/10<sup>31<\/sup>; CO<sub>2<\/sub>/);
        assert.match(html,/<h2 id="user-content-key-enter">Key <kbd>Enter<\/kbd><\/h2>/);
        assert.ok(html.includes('href="'+base+'guide/#user-content-steps">H<sub>2</sub>O</a>'));
        assert.match(html,/<td><kbd>\[<\/kbd><\/td>/);assert.match(html,/<td>m<sup>2<\/sup><\/td>/);
        assert.match(html,/<aside[^>]*>[\s\S]*<kbd>Enter<\/kbd>/);
        assert.equal(await read('_search/index.html'),oldSearch);
        assert.equal(await read('manifest.json'),oldManifest);
        await build({...common,inlineSemantics:false},root);assert.equal(await read('index.html'),old);
    }
});
test('malformed, attributed, unsupported raw HTML and literal examples do not gain markup or execution',async t=>{
    const {root,write,read}=await fixture(t);
    await write('docs/index.md',[
        '# Control',
        'Attributed <kbd id="evil" onclick="alert(1)">Ctrl</kbd> and <sup style="color:red">31</sup>.',
        'Unclosed <kbd>key.',
        'Mismatched <kbd>one<sub>two</kbd></sub>.',
        'Unsupported <kbd>one<img src="https://evil.invalid/x" onerror="alert(2)">two</kbd>.',
        'Unknown <samp>output</samp> and upper <KBD>key</KBD>.',
        'Deep '+'<kbd>'.repeat(17)+'X'+'</kbd>'.repeat(17)+'.',
        'Literal `<kbd>Ctrl</kbd>` and \\<sup\\>31\\</sup\\>.',
        '```html\n<kbd>Ctrl</kbd>\n<script>alert(3)</script>\n```',
        '<script>alert(4)</script>',
        '<iframe src="https://evil.invalid"></iframe>',
        'Valid <kbd>**Enter**</kbd>.'
    ].join('\n\n'));
    await build({inlineSemantics:true},root);const html=await read('index.html');
    assert.equal((html.match(/<kbd>/g)??[]).length,1);
    assert.match(html,/<kbd><strong>Enter<\/strong><\/kbd>/);
    assert.doesNotMatch(html,/<(?:script|iframe|img|samp|sup|sub)\b|(?:onclick|onerror|style|id)="evil/);
    assert.match(html,/&#x3C;kbd>Ctrl&#x3C;\/kbd>/);
    assert.match(html,/&#x3C;sup>31&#x3C;\/sup>/);
    const before=html;
    await write('docs/index.md','# Broken\n\n<kbd>[Missing](no.md)</kbd>');
    await assert.rejects(build({inlineSemantics:true},root),/Broken or unsafe URL/);assert.equal(await read('index.html'),before);
    for(const value of [null,0,'yes',{},[]])await assert.rejects(check({inlineSemantics:value},root),/inlineSemantics/);
});
test('collection override and watched cache cannot share differently interpreted identical source',async t=>{
    const {root,write,read}=await fixture(t);await mkdir(path.join(root,'old'));
    const text='# Sample\n\nPress <kbd>K</kbd>; x<sup>2</sup>.';
    await write('docs/index.md',text);await write('old/index.md',text);
    const config={entry:'/current/',base:'/pkg/',inlineSemantics:true,collections:[
        {source:'docs',entry:'/current/',label:'Current'},
        {source:'old',entry:'/old/',label:'Old',inlineSemantics:false}
    ]};
    enableWatchMarkdown(config);const cache=watchMarkdown(config);
    for(let i=0;i<2;i++){
        cache.begin();await build(config,root);cache.finish();
        assert.match(await read('current/index.html'),/<kbd>K<\/kbd>; x<sup>2<\/sup>/);
        assert.doesNotMatch(await read('old/index.html'),/<(?:kbd|sup)>/);
    }
    disableWatchMarkdown(config);
    await assert.rejects(check({...config,inlineSemantics:'bad'},root),/inlineSemantics/);
    await assert.rejects(check({...config,collections:[config.collections[0],{...config.collections[1],inlineSemantics:null}]},root),/inlineSemantics/);
});
