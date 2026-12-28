import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {searchEntries,rankSearch,searchStatus} from '../src/search-client.js';
import {build,check,defaultMessages} from '../src/index.js';

async function fixture(t){
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-messages-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    for(const [lang,title,heading] of [['ar','العربية','خطوات'],['ja','日本語','手順'],['ja2','日本語2','手順'],['en','English','Steps']]){
        await mkdir(path.join(root,lang));
        await writeFile(path.join(root,lang,'index.md'),`# ${title}\n\n## ${heading}\n\n> [!NOTE]\n> ${heading} **Note**\n\n> [!TIP]\n> ${heading}\n\n[Guide](guide.md)\n`);
        await writeFile(path.join(root,lang,'guide.md'),`# ${heading}\n\n${title}\n`);
    }
    return {root,read:file=>readFile(path.join(root,'dist-docs',file),'utf8')};
}

test('locale dictionaries are plain validated text; missing keys are English and inheritance is locale scoped',async t=>{
    const {root,read}=await fixture(t);
    assert.ok(Object.isFrozen(defaultMessages));
    await writeFile(path.join(root,'ar','guide.md'),'# خطوات\n\n## Lume label outline\n');
    await writeFile(path.join(root,'ar','extra.md'),'# ملحق\n');
    const collections=[{label:'日本語',source:'ja',entry:'/ja/'},{label:'العربية',source:'ar',entry:'/ar/',lang:'ar',dir:'rtl',messages:{search:'بحث',calloutNote:'ملاحظة',documentation:'التوثيق'}},
        {label:'日本語2',source:'ja2',entry:'/ja2/',messages:{calloutNote:'注記'}}];
    await build({base:'/project/',lang:'ja',entry:'/ar/',messages:{skip:'本文へ移動',search:'検索',calloutNote:'注意',nextPage:'次: {title}',introduction:'（はじめに）',pageNotFound:'ページが見つかりません'},callouts:true,search:true,headingIds:'github',collections,
        theme:{links:[{text:'日本語',href:'/ja/',lang:'ja',dir:'ltr'},{text:'العربية',href:'/ar/',lang:'ar',dir:'rtl'}]}},root);
    const ja=await read('ja/index.html'),ar=await read('ar/index.html'),ja2=await read('ja2/index.html');
    assert.match(ja,/<a class="skip" href="#content">本文へ移動<\/a>/);
    assert.match(ja,/<strong>注意<\/strong>/);assert.match(ja,/>次: 手順<\/a>/);assert.match(ja,/<strong lang="en" dir="ltr">Tip<\/strong>/);
    assert.match(ja2,/<strong>注記<\/strong>/);assert.match(ja2,/>本文へ移動<\/a>/);
    assert.match(ar,/<html lang="ar" dir="rtl">/);
    assert.match(ar,/<a class="skip" lang="en" dir="ltr" href="#content">Skip to content<\/a>/);
    assert.match(ar,/<strong>ملاحظة<\/strong>/);assert.match(ar,/<strong lang="en" dir="ltr">Tip<\/strong>/);
    assert.match(ar,/<p>خطوات <strong>Note<\/strong><\/p>/);
    assert.match(ar,/<nav aria-label="التوثيق">/);
    assert.match(ar,/<nav aria-labelledby="lume-label-outline"><span hidden id="lume-label-outline" lang="en" dir="ltr">On this page<\/span>/);
    assert.match(await read('ar/guide/index.html'),/<nav aria-labelledby="lume-lume-label-outline"><span hidden id="lume-lume-label-outline" lang="en" dir="ltr">On this page<\/span>/);
    assert.match(ar,/<a href="\/project\/ja\/" lang="ja" hreflang="ja" dir="ltr">日本語<\/a>/);assert.match(ar,/<a href="\/project\/ar\/" lang="ar" hreflang="ar" dir="rtl" aria-current="page">العربية<\/a>/);
    assert.match(ja,/<a href="\/project\/ar\/" lang="ar" hreflang="ar" dir="rtl">العربية<\/a>/);
    assert.match(await read('ar/extra/index.html'),/<a href="\/project\/ja\/" lang="ja" dir="ltr">日本語 （はじめに）<\/a>/);
    assert.match(await read('404.html'),/<html lang="ar" dir="rtl">/); // entry, not first collection
    assert.match(await read('404.html'),/<h1 lang="en" dir="ltr">Page not found<\/h1>/);
    assert.doesNotMatch(ar,/本文へ移動|ページが見つかりません|<script/);
});

test('invalid dictionaries fail before output and overrides are escaped in text, names and data',async t=>{
    const {root,read}=await fixture(t);
    let invoked=false;const getter={get skip(){invoked=true;return 'skip';}};
    for(const value of [null,[],new Date(),{unknown:'x'},{skip:''},{skip:1},{skip:'a\u0000b'},{skip:'x'.repeat(2049)},{searchCount:'matches'},{searchCount:'{count} {count}'},{searchHeading:'{wrong}'},{searchTitle:'{title} {other}'},{skip:'{count}'},getter,JSON.parse('{"__proto__":"pollute"}')])
        await assert.rejects(check({source:'ar',messages:value},root),/message/i);
    assert.equal(invoked,false);
    const attack='"><img src=x onerror=alert(1)>';
    await build({source:'ar',lang:'ar',dir:'rtl',callouts:true,search:true,messages:{skip:attack,documentation:attack,calloutNote:attack,searchEmpty:attack,searchCount:'{count} '+attack,searchHeading:'{title} '+attack}},root);
    const page=await read('index.html'),search=await read('_search/index.html');
    for(const html of [page,search]){assert.doesNotMatch(html,/<img src=x/);assert.match(html,/&quot;&gt;&lt;img src=x onerror=alert\(1\)&gt;/);}
    assert.match(page,/aria-label="&quot;&gt;&lt;img/);
    assert.match(page,/<strong>[^<]*&#x3C;img src=x onerror=alert\(1\)[^<]*<\/strong>/);
    assert.match(search,/data-empty="&quot;&gt;&lt;img/);
    await build({source:'ar',lang:'ar',dir:'rtl'},root);
    assert.match(await read('index.html'),/<nav aria-labelledby="lume-label-documentation"><span hidden id="lume-label-documentation" lang="en" dir="ltr">Documentation<\/span>/);
    await assert.rejects(check({source:'ar',theme:{links:[{text:'x',href:'/',lang:'ar" onmouseover="x'}]}},root),/lang must be/);
});

test('every search mode keeps the static fallback, preserves localized live-status labels and declares reactive controls',async t=>{
    const {root,read}=await fixture(t);
    for(const mode of [true,'body','body-words']){
        const config={source:'ja',lang:'ja',search:mode,messages:{search:'検索',searchHeading:'{title}を検索',searchCount:'{count} 件',searchClear:'クリア'}};
        await build(config,root);
        const html=await read('_search/index.html');
        const asset=(mode===true?'search':mode==='body'?'search-body':'search-body-words')+'-localized';
        assert.match(html,/<html lang="ja">/);assert.ok(html.includes(asset+'.js'));
        assert.match(html,/<h1>Documentationを検索<\/h1>/);assert.match(html,/<input id="search-query" dir="auto"/);
        assert.match(html,/<button id="search-clear" type="button" data-onclick="clear">クリア<\/button>/);
        assert.match(html,/role="status"[^>]*data-count="\{count\} 件"[^>]*data-count-lang="ja"[^>]*data-empty-lang="en"/);
        assert.match(html,/id="search-results"[^>]*><li[^>]*><a href="/);
        const script=await read('_lume/'+asset+'.js');assert.match(script,/Lume\.bindDom/);
        const messages={count:{text:'{count} 件',lang:'ja',dir:'ltr'},empty:{text:mode===true?'No matching titles or headings':'No matching titles, headings or prose',lang:'en',dir:'ltr'}};
        const entries=searchEntries([{text:'手順',label:'手順',blocks:['説明']}],mode!==true);
        const query=q=>searchStatus(rankSearch(entries,q,mode!==true).count,mode!==true,messages);
        assert.deepEqual(query('手順'),{text:'1 件',lang:'ja',dir:'ltr'});
        assert.deepEqual(query('no-match'),messages.empty);
        assert.deepEqual(query(''),{text:'1 件',lang:'ja',dir:'ltr'});
        assert.match(html,/data-lang="statusLang" data-dir="statusDir"/);
        await build({...config,messages:undefined},root);
        await assert.rejects(read('_lume/'+asset+'.js'),{code:'ENOENT'});
    }
});

test('generated 404 and redirect shells use the entry dictionary and leave fallback text marked English',async t=>{
    const {root,read}=await fixture(t);
    const cfg={source:'ar',lang:'ar',dir:'rtl',messages:{pageNotFound:'الصفحة غير موجودة',pageMoved:'انتقلت الصفحة'},redirects:{'/old/':'/guide/'}};
    await build(cfg,root);
    assert.match(await read('404.html'),/<h1>الصفحة غير موجودة<\/h1><a lang="en" dir="ltr"/);
    assert.match(await read('old/index.html'),/<h1>انتقلت الصفحة<\/h1><a lang="en" dir="ltr"/);
    await build({...cfg,legacySpa:true},root);
    assert.match(await read('404.html'),/<h1>الصفحة غير موجودة<\/h1><p><a lang="en" dir="ltr"/);
    assert.match(await read('404.html'),/script-src 'sha256-/);
});

test('ordinary missing-page recovery links only to actual configured entries and entry search',async t=>{
    const {root,read}=await fixture(t);
    const collections=[{label:'English <script>',source:'en',entry:'/en/',lang:'en',search:true},
        {label:'العربية',source:'ar',entry:'/ar/',lang:'ar',dir:'rtl',messages:{pageNotFound:'الصفحة غير موجودة',search:'بحث'},search:'body'},
        {label:'日本語',source:'ja',entry:'/ja/',lang:'ja',search:false,noindex:true}];
    const cfg={base:'/project/',entry:'/ar/',collections,siteUrl:'https://example.invalid/project/',sitemap:true};
    await build(cfg,root);
    const error=await read('404.html');
    assert.match(error,/<html lang="ar" dir="rtl">/);
    assert.match(error,/href="\/project\/ar\/_search\/">بحث<\/a>/);
    assert.match(error,/<a lang="en" dir="ltr" href="\/project\/en\/">English &lt;script&gt;<\/a>/);
    assert.match(error,/<a href="\/project\/ar\/">العربية<\/a>/);
    assert.match(error,/<a lang="ja" dir="ltr" href="\/project\/ja\/">日本語<\/a>/);
    assert.match(error,/name="robots" content="noindex"/);
    assert.doesNotMatch(error,/<script>|rel="canonical"|href="\/project\/ja\/_search\/"/);
    assert.doesNotMatch(await read('manifest.json'),/404.html/);
    assert.doesNotMatch(await read('sitemap.xml'),/404.html/);
    await build({...cfg,entry:'/ja/'},root);
    assert.doesNotMatch(await read('404.html'),/_search\//);
    assert.match(await read('404.html'),/<html lang="en">/);
    assert.match(await read('404.html'),/<a lang="ar" dir="rtl" href="\/project\/ar\/">العربية<\/a>/);
});

test('English search shell marks only the untranslated author label and query direction for non-English or RTL locales',async t=>{
    const {root,read}=await fixture(t);
    const collections=[
        {label:'العربية <img src=x>',source:'ar',entry:'/ar/',lang:'ar',dir:'rtl',search:'body'},
        {label:'日本語',source:'ja',entry:'/ja/',lang:'ja',search:'body-words'},
        {label:'English RTL',source:'en',entry:'/en/',lang:'en',dir:'rtl',search:true},
        {label:'English UK',source:'ja2',entry:'/uk/',lang:'en-GB',dir:'ltr',search:true}
    ];
    for(const base of ['/','/project/']){
        await build({base,collections},root);
        for(const [route,expected,asset] of [
            ['ar','<span lang="ar" dir="rtl">العربية &lt;img src=x&gt;</span>','search-body'],
            ['ja','<span lang="ja" dir="ltr">日本語</span>','search-body-words'],
            ['en','<span lang="en" dir="rtl">English RTL</span>','search'],
            ['uk','English UK','search']
        ]){
            const html=await read(route+'/_search/index.html');
            assert.match(html,/<html lang="en">/);
            assert.ok(html.includes('<h1>Search '+expected+'</h1>'));
            assert.ok(html.includes('<input id="search-query"'+(route==='uk'?'':' dir="auto"')+' type="search"'));
            assert.ok(html.includes('src="'+base+'_lume/'+asset+'.js"'));
            assert.match(html,/<button id="search-clear" type="button" data-onclick="clear">Clear<\/button>/);
            assert.match(html,/<p id="search-status" aria-live="polite" role="status" data-bind="status">\d+ entries<\/p>/);
            assert.doesNotMatch(html,/<img src=x|data-count=|-localized\.js/);
        }
    }
    await build({source:'ar',title:'العربية',lang:'ar',dir:'rtl',search:true},root);
    assert.match(await read('_search/index.html'),/<h1>Search <span lang="ar" dir="rtl">العربية<\/span><\/h1>/);
});

test('generated GFM footnote names use collection messages and English fallback without changing anchors or author headings',async t=>{
    const {root,read}=await fixture(t);
    const body='# Guide\n\n## Footnotes\n\nFirst[^a], again[^a], next[^9].\n\n[^a]: Alpha.\n\n[^9]: Beta.\n';
    for(const folder of ['ar','ja','ja2','en'])await writeFile(path.join(root,folder,'index.md'),body);
    for(const headingIds of ['safe','github']){
        const config={base:'/project/',entry:'/en/',lang:'en',headingIds,search:'body',collections:[
            {label:'English',source:'en',entry:'/en/'},
            {label:'العربية',source:'ar',entry:'/ar/',lang:'ar',dir:'rtl',messages:{footnotes:'الحواشي',footnoteBack:'مرجع {count}'}},
            {label:'日本語',source:'ja',entry:'/ja/',lang:'ja'},
            {label:'日本語2',source:'ja2',entry:'/ja2/',lang:'ja',messages:{footnotes:'注記 <x>',footnoteBack:'{count} に戻る " <x>'}}
        ]};
        const {enableWatchMarkdown,disableWatchMarkdown}=await import('../src/watch-markdown.js');
        enableWatchMarkdown(config);t.after(()=>disableWatchMarkdown(config));
        await build(config,root);
        await build(config,root); // cache is shared across identical authored Markdown
        const id=headingIds==='safe'?'user-content-footnote-label':'footnote-label';
        const authored=headingIds==='safe'?'user-content-footnotes':'footnotes';
        const manifest=JSON.parse(await read('manifest.json'));
        for(const [folder,label,back,fallback] of [
            ['en','Footnotes','Back to reference',false],['ar','الحواشي','مرجع',false],['ja','Footnotes','Back to reference',true],['ja2','注記 <x>','に戻る',false]
        ]){
            const html=await read(folder+'/index.html'),search=await read(folder+'/_search/index.html');
            const h=html.match(new RegExp('<h2[^>]*id="'+id+'"[^>]*>[\\s\\S]*?</h2>'))[0];
            assert.equal(h.includes('lang="en" dir="ltr"'),fallback);
            assert.ok(h.includes(label.replace('<','&lt;').replace('>','&gt;'))||h.includes(label.replace('<','&#x3C;')));
            assert.match(html,new RegExp('<h2 id="'+authored+'">Footnotes</h2>'));
            assert.match(html,new RegExp('aria-describedby="'+id+'"'));
            const toc=html.match(new RegExp('<a href="#'+id+'"[^>]*>[^<]+</a>'))[0];
            assert.equal(toc.includes('lang="en" dir="ltr"'),fallback);
            const targets=[...html.matchAll(/<a[^>]*data-footnote-backref[^>]*>/g)].map(x=>x[0]);
            assert.equal(targets.length,3);
            for(const [index,count] of ['1','1-2','2'].entries()){
                assert.equal(targets[index].includes('lang="en" dir="ltr"'),fallback);
                assert.ok(targets[index].includes(back)&&targets[index].includes(count));
            }
            assert.match(html,/href="\/project\/(?:en|ar|ja|ja2)\/#user-content-user-content-fnref-a-2"/);
            assert.ok(search.includes('href="/project/'+folder+'/#'+id+'">Guide <span'+(fallback?' lang="en" dir="ltr"':'')+'>'));
            assert.deepEqual(manifest.find(x=>x.route==='/'+folder+'/').headings,[{id:authored,text:'Footnotes'},{id,text:label}]);
            assert.doesNotMatch(h,/<x>/);
            assert.doesNotMatch(targets.join(' '),/aria-label="[^"]*"[^>]*onerror=/);
        }
    }
    for(const messages of [{footnotes:'{count}'},{footnoteBack:'back'},{footnoteBack:'{count} {count}'},{footnoteBack:'{other}'}])
        await assert.rejects(check({source:'ar',messages},root),/message/i);
});
