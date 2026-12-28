import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {build,check} from '../src/index.js';

async function fixture(t,body){
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-callouts-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    await mkdir(path.join(root,'docs'));
    const set=(file,text)=>writeFile(path.join(root,'docs',file),text);
    await set('index.md',body);
    await set('guide.md','# Guide\n\n## Details');
    const read=file=>readFile(path.join(root,'dist-docs',file),'utf8');
    return {root,set,read};
}
const sample=`# Home

> [!NOTE]
> Useful **message** and [guide](guide.md#details).
>
> - item

> [!TIP]\x20\x20
> `+`\`code\`

> [!IMPORTANT]
>
> Other paragraph.

> [!WARNING]
> \`\`\`js
> const x = '<script>';
> \`\`\`

> [!CAUTION]
> Last line.

> ordinary quote

> [!OTHER]
> Unknown.

> [!NOTE] inline
> Not a marker.

> \\[!NOTE]
> Escaped.

> &lbrack;!NOTE]
> Entity.

> outer
>
> > [!NOTE]
> > Nested.

- > [!NOTE]
  > List.

\`\`\`md
> [!NOTE]
> Code sample.
\`\`\`

> [!NOTE]

> [!CAUTION]
>

<aside class="lume-callout" onclick="alert(1)">raw markup</aside>
`;

test('GitHub-style callouts are opt-in, preserve the complete body and check all links at both bases',async t=>{
    const {root,set,read}=await fixture(t,sample);
    await build({},root);
    const off=await read('index.html'),css=await read('_lume/site.css');
    assert.match(off,/<blockquote>\s*<p>\[!NOTE\]/);
    assert.doesNotMatch(off,/class="lume-callout/);
    await build({callouts:false},root);
    assert.equal(await read('index.html'),off);
    assert.equal(await read('_lume/site.css'),css);
    for(const base of ['/','/pkg/']){
        const config={callouts:true,base,search:'body'};
        assert.equal((await check(config,root)).pages,2);
        await build(config,root);
        const html=await read('index.html');
        for(const kind of ['note','tip','important','warning','caution']){
            assert.match(html,new RegExp('<aside class="lume-callout lume-callout-'+kind+'" role="note">\\s*<p><strong>'+kind[0].toUpperCase()+kind.slice(1)+'</strong></p>'));
        }
        assert.equal((html.match(/<aside class="lume-callout /g)||[]).length,5);
        assert.match(html,/<strong>message<\/strong>/);
        assert.match(html,new RegExp('href="'+base+'guide/#user-content-details"'));
        assert.match(html,/<li>item<\/li>/);
        assert.match(html,/<code>code<\/code>/);
        assert.match(html,/<pre tabindex="0"><code class="language-js">const x =/);
        assert.match(html,/<blockquote>\s*<p>ordinary quote/);
        for(const literal of ['[!OTHER]','[!NOTE] inline','[!CAUTION]','Unknown.','Escaped.','Entity.','Nested.','List.','Code sample.'])assert.ok(html.includes(literal),literal);
        assert.doesNotMatch(html,/<script\b|onclick=|role="alert"/);
        assert.match(await read('_search/index.html'),/Useful message/);
        assert.ok((await read('_lume/site.css')).startsWith(css));
        assert.match(await read('_lume/site.css'),/\.lume-callout\{/);
        const preserved=await read('index.html');
        for(const link of ['missing.md','guide.md#missing','javascript:alert%281%29','../outside.md']){
            await set('index.md','# Test\n\n> [!WARNING]\n> [bad]('+link+')');
            await assert.rejects(build(config,root),/Broken or unsafe URL/);
            assert.equal(await read('index.html'),preserved);
        }
        await set('index.md',sample);
    }
    for(const val of [null,1,{},'github'])await assert.rejects(check({callouts:val},root),/callouts must be true or false/);
});

test('callout marker source handling is strict and collection overrides retain old syntax',async t=>{
    const {root,set,read}=await fixture(t,'# Main\r\n\r\n> [!NOTE]\r\n> Text\r\n');
    await mkdir(path.join(root,'legacy'));
    await writeFile(path.join(root,'legacy/index.md'),'# Old\n\n> [!NOTE]\n> Legacy');
    await build({callouts:true,collections:[{source:'docs',entry:'/',label:'Now'},{source:'legacy',entry:'/old/',label:'Old',callouts:false}]},root);
    assert.match(await read('index.html'),/<aside class="lume-callout lume-callout-note" role="note">\s*<p><strong>Note<\/strong><\/p>\s*<p>Text<\/p>/);
    assert.match(await read('old/index.html'),/<blockquote>\s*<p>\[!NOTE\]/);
    assert.doesNotMatch(await read('old/index.html'),/class="lume-callout/);
    await assert.rejects(check({collections:[{source:'docs',entry:'/',label:'Now'},{source:'legacy',entry:'/old/',label:'Old',callouts:null}]},root),/callouts must be true or false/);
    await assert.rejects(check({callouts:'bad',collections:[{source:'docs',entry:'/',label:'Now',callouts:true},{source:'legacy',entry:'/old/',label:'Old',callouts:false}]},root),/callouts must be true or false/);
});

test('ordinary quoted lists and Markdown references are not mistaken for alerts', async t => {
    const {root,read}=await fixture(t,[
        '# Home', '', '> - Quoted list', '', '> ## Quoted heading', '',
        '> [!NOTE]', '> Quoted link reference.', '', '[!NOTE]: guide.md#details', '',
        '> [!TIP]', '> Actual alert.'
    ].join('\n'));
    await build({callouts:true},root);
    const html=await read('index.html');
    assert.match(html,/<blockquote>\s*<ul>\s*<li>Quoted list<\/li>/);
    assert.match(html,/<blockquote>\s*<h2[^>]*>Quoted heading<\/h2>/);
    assert.match(html,/<blockquote>\s*<p><a href="\/guide\/#user-content-details">!NOTE<\/a>/);
    assert.match(html,/<aside class="lume-callout lume-callout-tip" role="note">/);
    assert.doesNotMatch(html,/lume-callout-note/);
});
