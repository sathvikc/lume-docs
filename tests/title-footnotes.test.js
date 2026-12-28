import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {build,check,serve} from '../src/index.js';

async function fixture(t){
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-title-footnotes-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    await mkdir(path.join(root,'docs'));
    return {root,put:(file,body)=>writeFile(path.join(root,'docs',file),body),read:file=>readFile(path.join(root,'dist-docs',file),'utf8')};
}
const body='# API[^a] **reference** and [guide](https://example.com)[^a]\n\nBody[^a].\n\n[^a]: Experimental behavior.\n';

test('first heading retains generated references, canonical anchor and aliases without changing plain metadata or ordinary title semantics',async t=>{
    const {root,put,read}=await fixture(t);
    await put('index.md',body+'\n[Old heading](#old-api)\n\n[Other title](other.md)\n');
    await put('other.md','# Other\n\n[Canonical heading](index.md#api1-reference-and-guide1)\n\n[Old heading](index.md#old-api)\n');
    for(const headingIds of ['safe','github'])for(const base of ['/','/pkg/']){
        const prefix=headingIds==='safe'?'user-content-':'',config={headingIds,base,search:'body',headingAliases:{'index.md':{'old-api':'api1-reference-and-guide1'}}};
        await check(config,root,{allLinks:true});
        await build(config,root);
        const html=await read('index.html'),search=await read('_search/index.html'),manifest=JSON.parse(await read('manifest.json'));
        const title=html.match(/<h1>([\s\S]*?)<\/h1>/)[1];
        assert.match(title,/^API<sup><a [^>]*data-footnote-ref[^>]*>1<\/a><\/sup> reference and guide<sup><a [^>]*data-footnote-ref[^>]*>1<\/a><\/sup>$/);
        assert.doesNotMatch(title,/<strong>|https:\/\/example\.com/);
        assert.match(html,/<title>API reference and guide \| Documentation<\/title>/);
        assert.ok(html.includes('<div id="'+prefix+'api1-reference-and-guide1" class="page-anchor"><span id="'+prefix+'old-api" aria-hidden="true"></span></div>'));
        assert.ok(html.includes('aria-describedby="'+prefix+'footnote-label"'));
        for(const [suffix,count] of [['','1'],['-2','1-2'],['-3','1-3']]){
            const id='user-content-user-content-fnref-a'+suffix;
            assert.equal(html.split('id="'+id+'"').length,2);
            assert.ok(html.includes('href="'+base+'#'+id+'" data-footnote-backref="" aria-label="Back to reference '+count+'"'));
        }
        assert.equal(manifest.find(x=>x.route==='/').title,'API reference and guide');
        assert.ok(search.includes('href="'+base+'">API reference and guide</a>'));
        assert.ok((await read('other/index.html')).includes('href="'+base+'#'+prefix+'api1-reference-and-guide1"'));
        for(const prerender of [undefined,['/']]){
            const handle=await serve(config,root,{port:0,prerender});
            try{assert.equal(await (await fetch(handle.url)).text(),html);assert.equal(await (await fetch(handle.url+'_search/')).text(),search);}
            finally{await handle.close();}
        }
    }
});

test('title-only reference, matching and differing frontmatter, ordinary headings and localized fallback',async t=>{
    const {root,put,read}=await fixture(t);
    await put('index.md','# [^a]\n\n[^a]: Note.\n');
    await build({lang:'ar',dir:'rtl',messages:{footnotes:'الحواشي',footnoteBack:'مرجع {count}'},search:true},root);
    let html=await read('index.html');
    assert.match(html,/<h1>index<sup><a /);assert.match(html,/<title>index \| Documentation<\/title>/);
    assert.match(html,/aria-label="مرجع 1"/);
    await put('index.md','---\ntitle: API reference and guide\n---\n\n'+body);
    await build({frontmatter:true},root);
    html=await read('index.html');assert.match(html,/<h1>API<sup><a /);assert.doesNotMatch(html,/<h2[^>]*>API/);
    await put('index.md','---\ntitle: Custom title\n---\n\n'+body);
    await build({frontmatter:true},root);
    html=await read('index.html');assert.match(html,/<h1>Custom title<\/h1>/);assert.match(html,/<h2[^>]*>API<sup><a /);assert.match(html,/<strong>reference<\/strong>/);
    await put('index.md','# Plain **title** with ![Logo](missing.png) and [text](https://example.com)\n\n## Another heading\n');
    await build({},root);
    html=await read('index.html');assert.match(html,/<h1>Plain title with  and text<\/h1>/);assert.doesNotMatch(html,/missing\.png|https:\/\/example\.com/);
    await put('index.md','# API[^a]\n\n## user-content-fnref-a\n\n[^a]: Note.\n');
    await assert.rejects(check({},root),/Duplicate ID/);
});

test('first-title references preserve the sanitized plain-title contract for nearby Markdown forms',async t=>{
    const {root,put,read}=await fixture(t);
    const cases=[
        ['Title <!--hidden-->[^a]','Title ',{},/Title <sup><a /],
        ['H <sup>2</sup> <kbd>Key</kbd>[^a]','H 2 Key',{inlineSemantics:true},/H 2 Key<sup><a /],
        ['Title <span onclick="alert(1)">safe</span>[^a]','Title safe',{},/Title safe<sup><a /]
    ];
    for(const [heading,title,options,visible] of cases){
        await put('index.md','# '+heading+'\n\n[^a]: Note.\n');
        await build(options,root);
        const html=await read('index.html'),actual=html.match(/<h1>([\s\S]*?)<\/h1>/)[1];
        assert.match(actual,visible);assert.doesNotMatch(actual,/hidden|<kbd>|<sup>2|onclick=|<span/);
        assert.equal(JSON.parse(await read('manifest.json'))[0].title,title);
        assert.match(html,/data-footnote-backref="" aria-label="Back to reference 1"/);
    }
    await put('index.md','Before.\n\n> # Heading[^a]\n\nAfter.\n\n[^a]: Note.\n');
    await build({},root);
    const html=await read('index.html');
    assert.match(html,/<h1>Heading<sup><a /);
    assert.match(html,/<p>Before\.<\/p>\n<blockquote>\n<div id="user-content-heading1" class="page-anchor"><\/div>\n<\/blockquote>/);
    assert.equal(html.split('id="user-content-user-content-fnref-a"').length,2);
});

test('headings inside generated footnote definitions are sections, not document titles',async t=>{
    const {root,put,read}=await fixture(t);
    const markdown='Call[^a][^b].\n\n[^a]: # Note heading\n\n[^b]: > Nested note heading\n    > ===================\n';
    await put('index.md',markdown+'\n[Old note heading](#old-note)\n');
    for(const headingIds of ['safe','github'])for(const base of ['/','/pkg/']){
        const prefix=headingIds==='safe'?'user-content-':'',config={base,headingIds,search:'body',headingAliases:{'index.md':{'old-note':'note-heading'}}};
        await check(config,root,{allLinks:true});await build(config,root);
        const html=await read('index.html'),manifest=JSON.parse(await read('manifest.json')),search=await read('_search/index.html');
        assert.equal(manifest[0].title,'index');
        assert.match(html,/<h1>index<\/h1>/);
        assert.ok(html.includes('<h2 id="'+prefix+'note-heading"><span id="'+prefix+'old-note" aria-hidden="true"></span>Note heading</h2>'));
        assert.ok(html.includes('<blockquote>\n<h2 id="'+prefix+'nested-note-heading">Nested note heading</h2>'));
        assert.ok(html.includes('href="'+base+'#'+prefix+'old-note"'));
        assert.ok(html.includes('<a href="#'+prefix+'note-heading">Note heading</a>'));
        assert.ok(search.includes('href="'+base+'#'+prefix+'note-heading">index <span>› Note heading</span>'));
        assert.ok(search.includes('href="'+base+'#'+prefix+'nested-note-heading">index <span>› Nested note heading</span>'));
        assert.deepEqual(manifest[0].headings.map(h=>h.text),['Footnotes','Note heading','Nested note heading']);
        for(const label of ['a','b']){
            assert.ok(html.includes('id="user-content-user-content-fnref-'+label+'"'));
            assert.ok(html.includes('href="'+base+'#user-content-user-content-fnref-'+label+'" data-footnote-backref'));
        }
        const live=await serve(config,root,{port:0,prerender:['/']});
        try{assert.equal(await (await fetch(live.url)).text(),html);assert.equal(await (await fetch(live.url+'_search/')).text(),search);}
        finally{await live.close();}
    }
    await put('index.md','---\ntitle: Note heading\n---\n\n'+markdown);
    await build({frontmatter:true,lang:'ar',dir:'rtl',messages:{footnotes:'الحواشي'}},root);
    let html=await read('index.html');
    assert.match(html,/<h1>Note heading<\/h1>/);
    assert.match(html,/<h2 id="user-content-note-heading">Note heading<\/h2>/);
    assert.match(html,/<h2[^>]*>الحواشي<\/h2>/);
    await put('index.md','<section data-footnotes>\n\n# Author title\n\n</section>\n\n'+markdown);
    await build({},root);
    html=await read('index.html');
    assert.match(html,/<h1>Author title<\/h1>/);
    assert.match(html,/<h2 id="user-content-note-heading">Note heading<\/h2>/);
    assert.equal((await read('manifest.json')).includes('"title": "Author title"'),true);
});
