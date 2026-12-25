import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {build,check} from '../src/index.js';

async function fixture(t){
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-language-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    for(const [folder,title,heading] of [['fr','Bonjour','Étapes'],['ar','مرحبا','خطوات']]){
        await mkdir(path.join(root,folder));
        await writeFile(path.join(root,folder,'index.md'),`# ${title}\n\n## ${heading}\n\n[Guide](guide.md)\n\n\`\`\`js\nconst x = "a < b";\n\`\`\`\n`);
        await writeFile(path.join(root,folder,'guide.md'),`# ${heading}\n\n${title}\n`);
    }
    return {root, read:file=>readFile(path.join(root,'dist-docs',file),'utf8')};
}

test('document language and direction are explicit, preserving article bytes apart from LTR code direction',async t=>{
    const {root,read}=await fixture(t);
    await build({source:'fr',lang:'FR-ca'},root);
    assert.match(await read('index.html'),/<html lang="fr-CA">/);
    for(const base of ['/','/project/']){
        await build({source:'ar',base,search:'body'},root);
        const old=await read('index.html'),css=await read('_lume/site.css');
        assert.match(old,/<html lang="en">/);
        await build({source:'ar',base,search:'body',lang:'ar',dir:'rtl'},root);
        const page=await read('index.html'),search=await read('_search/index.html');
        assert.match(page,/<html lang="ar" dir="rtl">/);
        assert.match(page,/<a class="skip" lang="en"/);
        assert.match(page,/<pre tabindex="0" dir="ltr">/);
        assert.equal(page.match(/<article[\s\S]+?<\/article>/)[0].replace(' dir="ltr"',''),old.match(/<article[\s\S]+?<\/article>/)[0]);
        assert.match(search,/<html lang="en">/);
        assert.match(search,/<li lang="ar" dir="rtl" data-body=/);
        assert.match(search,/خطوات/);
        assert.equal(await read('_lume/site.css'),css);
        assert.match(await read('404.html'),/<html lang="en">/);
    }
});

test('collection language defaults and overrides stay independent',async t=>{
    const {root,read}=await fixture(t);
    await build({lang:'FR-ca',dir:'ltr',search:true,collections:[
        {label:'Français',source:'fr',entry:'/'},
        {label:'العربية',source:'ar',entry:'/ar/',lang:'ar',dir:'rtl'}
    ]},root);
    assert.match(await read('index.html'),/<html lang="fr-CA" dir="ltr">/);
    assert.match(await read('index.html'),/<a href="\/ar\/" lang="ar" dir="rtl">العربية<\/a>/);
    assert.match(await read('ar/index.html'),/<html lang="ar" dir="rtl">/);
    assert.match(await read('ar/_search/index.html'),/<li lang="ar" dir="rtl">/);
    assert.doesNotMatch(await read('_search/index.html'),/مرحبا/);
});

test('invalid language and direction fail check before building',async t=>{
    const {root}=await fixture(t);
    for(const lang of [null,'','a b','fr_CA','fr" onclick="x',[],42])await assert.rejects(check({source:'fr',lang},root),/lang must be/);
    for(const dir of [null,'auto','RTL','rtl"',true])await assert.rejects(check({source:'ar',dir},root),/dir must be/);
});

test('generated English leaves are isolated without relabeling translated articles or authored emphasis',async t=>{
    const {root,read}=await fixture(t);
    await writeFile(path.join(root,'ar','index.md'),'---\nlayout: home\ntitle: مرحبا\n---\n\n[Guide](guide.md)\n');
    await writeFile(path.join(root,'ar','guide.md'),'# خطوات\n\n> [!NOTE]\n> نص عربي **Note**.\n\n## تفاصيل\n');
    const config={source:'ar',frontmatter:true,callouts:true,search:true,githubSource:{repository:'owner/repo',commit:'a'.repeat(40)}};
    for(const language of [{lang:'ar',dir:'rtl'},{lang:'fr',dir:'ltr'},{lang:'en',dir:'rtl'},{}]){
        await build({...config,...language},root);
        const home=await read('index.html'),guide=await read('guide/index.html');
        const attrs=language.lang?' lang="en" dir="ltr"':'';
        assert.ok(home.includes(`<a class="skip"${attrs} href="#content">Skip to content</a>`));
        assert.ok(home.includes(`<a class="search-link"${attrs} href="/_search/">Search</a>`));
        assert.ok(home.includes(`<summary${attrs}>Browse documentation</summary>`));
        assert.ok(guide.includes(`<strong${attrs}>On this page</strong>`));
        assert.ok(guide.includes(`<a${attrs} href="https://github.com/owner/repo/blob/${'a'.repeat(40)}/guide.md">View source on GitHub</a>`));
        assert.ok(guide.includes(`<strong${attrs}>Note</strong>`));
        assert.match(guide,/<p>نص عربي <strong>Note<\/strong>\.<\/p>/);
        assert.match(guide,/<aside class="lume-callout lume-callout-note" role="note">/);
        assert.doesNotMatch(guide,/<article[^>]*(lang|dir)=|<aside[^>]*(lang|dir)=/);
    }
});

test('version fallback suffix is English, while the author label retains its collection language',async t=>{
    const {root,read}=await fixture(t);
    await writeFile(path.join(root,'fr','extra.md'),'# Supplément\n');
    await writeFile(path.join(root,'ar','extra-ar.md'),'# ملحق\n');
    const collections=[{label:'Français & plus',source:'fr',entry:'/'},{label:'العربية',source:'ar',entry:'/ar/'}];
    await build({collections},root);
    const old=await read('extra/index.html');
    assert.match(old,/<a href="\/ar\/">العربية \(introduction\)<\/a>/);
    assert.doesNotMatch(old,/<span[^>]*>\(introduction\)/);
    await build({collections:[{...collections[0],lang:'fr',dir:'ltr'},{...collections[1],lang:'ar',dir:'rtl'}]},root);
    const fr=await read('extra/index.html'),ar=await read('ar/extra-ar/index.html');
    assert.match(fr,/<a href="\/ar\/" lang="ar" dir="rtl">العربية <span lang="en" dir="ltr">\(introduction\)<\/span><\/a>/);
    assert.match(ar,/<a href="\/" lang="fr" dir="ltr">Français &amp; plus <span lang="en" dir="ltr">\(introduction\)<\/span><\/a>/);
    const equivalent=await read('index.html');
    assert.match(equivalent,/<a href="\/ar\/" lang="ar" dir="rtl">العربية<\/a>/);
    // An English right-to-left collection still needs the LTR suffix.
    await build({collections:[collections[0],{...collections[1],lang:'en',dir:'rtl'}]},root);
    assert.match(await read('extra/index.html'),/<a href="\/ar\/" dir="rtl">العربية <span lang="en" dir="ltr">\(introduction\)<\/span><\/a>/);
});
