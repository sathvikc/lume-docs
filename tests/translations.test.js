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

const headOf=html=>html.match(/<head>[\s\S]*?<\/head>/)[0];
const alternates=html=>Array.from(headOf(html).matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)" \/>/g),m=>[m[1],m[2]]);

test('explicit translations and production URL derive reciprocal indexable head alternates only',async t=>{
    const {root,config,read}=await fixture(t);
    const translations=[['/en/setup/','/ar/dalil/','/ja/setup/'],['/en1/setup/','/ar1/dalil/']];
    const collections=config.collections.map(c=>({...c,noindex:['ja','en1','ar1'].includes(c.source)}));
    for(const base of ['/','/project/']){
        const siteUrl='https://docs.example.invalid:8443'+base,options={...config,collections,base,translations,siteUrl,sitemap:true,redirects:{'/old/':'/en/setup/'}};
        await build(options,root);
        const en=await read('en/setup/index.html'),ar=await read('ar/dalil/index.html'),ja=await read('ja/setup/index.html');
        const expected=[['en',siteUrl+'en/setup/'],['ar',siteUrl+'ar/dalil/']];
        assert.deepEqual(alternates(en),expected);assert.deepEqual(alternates(ar),expected);
        assert.match(headOf(en),new RegExp('<link rel="canonical" href="'+siteUrl+'en/setup/" />'));
        assert.match(headOf(ar),new RegExp('<link rel="canonical" href="'+siteUrl+'ar/dalil/" />'));
        assert.match(headOf(ja),/<meta name="robots" content="noindex">/);
        assert.ok(languages(en).includes(base+'ja/setup/'));assert.ok(languages(ja).includes(base+'en/setup/'));
        for(const file of ['ja/setup/index.html','en1/setup/index.html','ar1/dalil/index.html','en/untranslated/index.html','en/index.html','en/_search/index.html','404.html','old/index.html'])assert.deepEqual(alternates(await read(file)),[],file);
        const xml=await read('sitemap.xml');assert.doesNotMatch(xml,/xhtml:link|ja\/setup|en1\/setup|ar1\/dalil/);assert.ok(xml.includes(siteUrl+'en/setup/'));
        await build({...options,sitemap:false},root);assert.deepEqual(alternates(await read('en/setup/index.html')),expected);
        await build({...options,siteUrl:undefined,sitemap:false},root);assert.deepEqual(alternates(await read('en/setup/index.html')),[]);
        await build({...options,translations:undefined},root);assert.deepEqual(alternates(await read('en/setup/index.html')),[]);
        // One eligible member is not a useful reciprocal set.
        await build({...options,collections:collections.map(c=>({...c,noindex:c.source!=='en'}))},root);
        assert.deepEqual(alternates(await read('en/setup/index.html')),[]);
        // If an older version is explicitly indexable, it has its own set only.
        await build({...options,collections:config.collections},root);
        assert.deepEqual(alternates(await read('en1/setup/index.html')),[['en',siteUrl+'en1/setup/'],['ar',siteUrl+'ar1/dalil/']]);
    }
});

test('extended locale forms stay in content and human navigation but are not guessed for head alternates',async t=>{
    const {root,config,read}=await fixture(t);
    const tags=['EN-gb','zh-hant-tw','es-419','ja-JP-u-ca-japanese','tlh'];
    const collections=config.collections.map((c,i)=>({...c,lang:tags[i]}));
    const group=['/en/setup/','/ar/dalil/','/en1/setup/','/ar1/dalil/','/ja/setup/'];
    const siteUrl='https://docs.example.invalid/',options={...config,collections,siteUrl,translations:[group]};
    await build(options,root);
    const expected=[['en-GB',siteUrl+'en/setup/'],['zh-Hant-TW',siteUrl+'ar/dalil/']];
    const en=await read('en/setup/index.html'),ar=await read('ar/dalil/index.html');
    assert.deepEqual(alternates(en),expected);assert.deepEqual(alternates(ar),expected);
    for(const [file,lang] of [['en1/setup/index.html','es-419'],['ar1/dalil/index.html','ja-JP-u-ca-japanese'],['ja/setup/index.html','tlh']]){
        const html=await read(file);assert.match(html,new RegExp('<html lang="'+lang+'"'));assert.deepEqual(alternates(html),[]);
        assert.ok(html.includes('hreflang="'+lang+'"'));assert.ok(en.includes('hreflang="'+lang+'"'));
    }
    await build({...options,translations:[[group[0],group[2]]]},root);assert.deepEqual(alternates(await read('en/setup/index.html')),[]);
    // Regional variants remain distinct, self-canonical targets, never an
    // invented bare language or x-default.
    const regional=collections.map((c,i)=>i===1?{...c,lang:'en-US'}:c);
    await build({...options,collections:regional,translations:[[group[0],group[1]]]},root);
    const regionalExpected=[['en-GB',siteUrl+'en/setup/'],['en-US',siteUrl+'ar/dalil/']];
    assert.deepEqual(alternates(await read('en/setup/index.html')),regionalExpected);
    assert.deepEqual(alternates(await read('ar/dalil/index.html')),regionalExpected);
    assert.doesNotMatch(headOf(await read('en/setup/index.html')),/hreflang="(?:en|x-default)"/);

    await assert.rejects(check({...options,collections:collections.map((c,i)=>i===1?{...c,lang:'en-GB'}:c)},root),/repeats language/);
    await assert.rejects(check({...options,collections:collections.map((c,i)=>i===1?{...c,lang:'ar" onclick="x'}:c)},root),/lang must be/);
    await assert.rejects(check({...options,base:'/project/',siteUrl:'https://docs.example.invalid/./project/'},root),/siteUrl/);
    await assert.rejects(check({...options,translations:[['/en/setup/','/ar/../dalil/']]},root),/directory-style/);
});
