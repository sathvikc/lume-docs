import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {build,check} from '../src/index.js';

async function fixture(t){
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-translations-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    const collections=[];
    for(const [source,label,lang,dir,versioned] of [
        ['en','English 2','en','ltr',true],['ar','العربية 2','ar','rtl',true],
        ['en1','English 1','en','ltr',true],['ar1','العربية 1','ar','rtl',true],
        ['ja','日本語','ja','ltr',false]
    ]){
        await mkdir(path.join(root,source));
        for(const file of ['index','setup','untranslated'])await writeFile(path.join(root,source,file+'.md'),'# '+label+' '+file+'\n\n## Topic\n');
        const entry='/'+source+'/';
        collections.push({source,label,lang,dir,versioned,entry,navigation:[{title:label,pages:[{file:'index.md'},{file:'setup.md',route:entry+(lang==='ar'?'dalil/':'setup/')},{file:'untranslated.md'}]}],...(lang==='ar'?{messages:{languages:'اللغات'}}:{})});
    }
    return {root,config:{collections,entry:'/en/',search:true},read:file=>readFile(path.join(root,'dist-docs',file),'utf8')};
}
const languages=html=>html.match(/<nav class="header-links languages".*?<\/nav>/)?.[0];
const versions=html=>html.match(/<nav [^>]* class="versions".*?<\/nav>/)?.[0];

test('explicit route groups connect translated pages without guessing paths, missing translations or versions',async t=>{
    const {root,config,read}=await fixture(t);
    const translations=[['/en/setup/','/ar/dalil/','/ja/setup/'],['/en1/setup/','/ar1/dalil/']];
    await build(config,root);
    const old=await read('en/setup/index.html');
    assert.equal(languages(old),undefined);
    assert.match(versions(old),/href="\/ar\/dalil\/"/); // same filename wrongly crosses languages
    for(const base of ['/','/project/']){
        await build({...config,base,translations},root);
        const prefix=base.slice(0,-1);
        const en=await read('en/setup/index.html'),ar=await read('ar/dalil/index.html'),ja=await read('ja/setup/index.html'),en1=await read('en1/setup/index.html');
        assert.match(languages(en),/aria-label="Languages"/);
        assert.ok(languages(en).includes(`href="${prefix}/en/setup/" lang="en" hreflang="en" dir="ltr" aria-current="page">English 2`));
        assert.ok(languages(en).includes(`href="${prefix}/ar/dalil/" lang="ar" hreflang="ar" dir="rtl">العربية 2`));
        assert.ok(languages(ar).includes('aria-label="اللغات"'));
        assert.ok(languages(ar).includes('dir="rtl" aria-current="page"'));
        assert.match(languages(ja),/aria-labelledby="lume-label-languages"><span hidden id="lume-label-languages" lang="en" dir="ltr">Languages/);
        assert.equal((languages(ja).match(/aria-current="page"/g)||[]).length,1);
        assert.doesNotMatch(languages(en),/\/en1\/|\/ar1\//);
        assert.ok(languages(en1).includes(`href="${prefix}/ar1/dalil/"`));
        assert.ok(versions(en).includes(`href="${prefix}/en1/setup/"`));assert.doesNotMatch(versions(en),/\/ar\//);
        assert.ok(versions(ar).includes(`href="${prefix}/ar1/dalil/"`));assert.doesNotMatch(versions(ar),/\/en\//);
        assert.equal(versions(ja),undefined);
        for(const file of ['en/index.html','en/untranslated/index.html','ar/untranslated/index.html','en/_search/index.html','404.html'])assert.equal(languages(await read(file)),undefined);
        assert.doesNotMatch(en,/<script/);
    }
    await build(config,root);
    assert.equal(await read('en/setup/index.html'),old);
});

test('translation groups reject ambiguous or nonexistent routes, single-source use and misplaced options',async t=>{
    const {root,config}=await fixture(t);
    for(const translations of [null,{},[],[['/en/setup/']], [['/en/setup/','/en1/setup/']], [['/en/setup/','/ar/dalil/'],['/ar/dalil/','/ja/setup/']], [['/en/setup/','/ar/missing/']], [['/en/setup/','/ar/setup/']], [['/en/setup/','/ar/_search/']], [['/en/setup/','/ar/dalil/#x']], [['/en/setup/','/ar/dalil/?x']], [['/en/setup/','https://example.com/ar/']], [['/en/setup/','/AR/dalil/']], [['/en/setup/','/en/setup/']]])
        await assert.rejects(check({...config,translations},root),/translations/i);
    await assert.rejects(check({source:'en',translations:[['/','/ar/']]},root),/translations requires collections/);
    await assert.rejects(check({...config,collections:config.collections.map((c,i)=>i?c:{...c,translations:[]})},root),/translations belongs in the site/);
    await assert.rejects(check({...config,redirects:{'/old/':'/ar/dalil/'},translations:[['/en/setup/','/old/']]},root),/translations page route not found/);
    // Label text is escaped and no locale-derived class or URL is interpolated.
    await build({...config,collections:config.collections.map((c,i)=>i?c:{...c,label:'<svg onload=alert(1)>'}),translations:[['/en/setup/','/ar/dalil/']]},root);
    const html=await readFile(path.join(root,'dist-docs/ar/dalil/index.html'),'utf8');
    assert.match(languages(html),/&lt;svg onload=alert\(1\)&gt;/);
    assert.doesNotMatch(languages(html),/<svg/);
});

test('four or more language choices use a native disclosure with the current label and in-flow version coexistence',async t=>{
    const {root,config,read}=await fixture(t);
    await mkdir(path.join(root,'fr'));
    await writeFile(path.join(root,'fr','index.md'),'# Français\n');
    await writeFile(path.join(root,'fr','setup.md'),'# Installation\n');
    const collections=[...config.collections,{source:'fr',entry:'/fr/',label:'Français',lang:'fr',versioned:false}];
    const small=['/en/setup/','/ar/dalil/','/ja/setup/'];
    const cssBaseline=await (async()=>{await build({...config,collections,translations:[small]},root);return read('_lume/site.css');})();
    const before=await read('en/setup/index.html');
    assert.match(before,/<nav class="header-links languages" aria-label="Languages"><ul>/);
    assert.doesNotMatch(before,/language-compact|lume-header-navigation/);
    assert.doesNotMatch(cssBaseline,/language-coexist/);
    await build({...config,collections,translations:[[...small,'/fr/setup/']]},root);
    const en=await read('en/setup/index.html'),ar=await read('ar/dalil/index.html'),ja=await read('ja/setup/index.html');
    assert.match(en,/<nav class="header-links languages language-compact" aria-label="Languages"><details name="lume-header-navigation"><summary><span>Languages<\/span>: <bdi lang="en" dir="ltr">English 2<\/bdi><\/summary><ul>/);
    assert.match(ar,/<summary><span>اللغات<\/span>: <bdi lang="ar" dir="rtl">العربية 2<\/bdi><\/summary>/);
    assert.match(ja,/<summary><span lang="en" dir="ltr">Languages<\/span>: <bdi lang="ja" dir="ltr">日本語<\/bdi><\/summary>/);
    assert.match(en,/<nav aria-label="Documentation versions" class="versions language-coexist"><details name="lume-header-navigation">/);
    assert.equal((en.match(/lang="en" hreflang="en" dir="ltr" aria-current="page"/g)||[]).length,1);
    assert.doesNotMatch(en,/<script|role="menu"|<details open name="lume-header-navigation"/);
    assert.doesNotMatch(await read('en/untranslated/index.html'),/language-compact|lume-header-navigation/);
    assert.match(await read('_lume/site.css'),/\.versions\.language-coexist ul\{position:static/);
    assert.ok((await read('_lume/site.css')).startsWith(cssBaseline));
});
