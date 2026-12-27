import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {searchEntries,rankSearch,rankArabicSearch,searchSegments} from '../src/search-client.js';
import {build,check} from '../src/index.js';

test('word fallback is opt-in, collection-local and reuses the body index',async t=>{
    const root=await mkdtemp(join(tmpdir(),'lume-word-search-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    for(const folder of ['ja','en','fr'])await mkdir(join(root,folder));
    await writeFile(join(root,'ja/index.md'),'# Rust\n\n## Cargoでプロジェクトを作成する\n\n`const`キーワードで変数を宣言する。\n\n```text\n秘密惑星\n```\n');
    await writeFile(join(root,'en/index.md'),'# English\n\nOne two.\n');
    await writeFile(join(root,'fr/index.md'),'# Français\n');
    const read=file=>readFile(join(root,'dist-docs',file),'utf8');
    for(const base of ['/','/project/']){
        const cfg={base,search:'body',entry:'/ja/',collections:[
            {label:'日本語',source:'ja',entry:'/ja/',lang:'ja'},
            {label:'English',source:'en',entry:'/en/'},
            {label:'Français',source:'fr',entry:'/fr/',lang:'fr',search:true}
        ]};
        await build(cfg,root);
        const files=['ja/index.html','en/index.html','fr/index.html','en/_search/index.html','fr/_search/index.html','_lume/search.js','_lume/search-body.js','manifest.json','_lume/site.css'];
        const before=await Promise.all(files.map(read)),literal=await read('ja/_search/index.html');
        await assert.rejects(read('_lume/search-body-words.js'),{code:'ENOENT'});
        await build({...cfg,collections:cfg.collections.map(c=>c.lang==='ja'?{...c,search:'body-words'}:c)},root);
        assert.deepEqual(await Promise.all(files.map(read)),before);
        const html=await read('ja/_search/index.html');
        assert.equal(html.replace('search-body-words.js','search-body.js').replace(' data-locale="ja"',''),literal);
        assert.match(html,new RegExp('src="'+base+'_lume/search-body-words.js"'));
        assert.match(html,/data-locale="ja"/);
        assert.doesNotMatch(html,/秘密惑星/);
        assert.doesNotMatch(await read('ja/index.html'),/<script/);
    }
    await assert.rejects(check({source:'ja',search:'words'},root),/search must be/);
});

test('word fallback keeps literal hits, punctuation, scope, clear and old browser behavior',async t=>{
    const root=await mkdtemp(join(tmpdir(),'lume-word-client-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    await mkdir(join(root,'docs'));await writeFile(join(root,'docs/index.md'),'# Reader\n');
    await build({lang:'ja',search:'body-words'},root);
    const script=await readFile(join(root,'dist-docs/_lume/search-body-words.js'),'utf8');
    assert.match(script,/mountSearch\(true,true,false\)/);
    function model(intl){
        const entries=searchEntries([
            ['Cargoでプロジェクトを作成する',[]],['所有権と関数',[]],['定数',['const キーワードで宣言する。']],
            ['メモリ確保',[]],['関数',['メモリを確保する。']],['その他',['Cargoの話。','プロジェクトを作成する。']]
        ].map(([text,blocks])=>({text,label:text,blocks})),true);
        const segment=searchSegments('ja',intl);
        return q=>rankSearch(entries,q,true,segment).ordered.filter(r=>!r.hidden).map(r=>r.id);
    }
    const modern=model(Intl);
    assert.deepEqual(modern('Cargoプロジェクト作成'),[0]);
    assert.deepEqual(modern('所有権関数'),[1]);
    assert.deepEqual(modern('constキーワード宣言'),[2]);
    assert.deepEqual(modern('メモリ確保'),[3]); // don't broaden an existing literal hit
    assert.deepEqual(modern('Cargo::@@@プロジェクト'),[]);
    assert.deepEqual(modern('!!!'),[]);
    assert.deepEqual(modern('Ｃａｒｇｏ'),[0,5]); // NFKC, same previous order
    assert.deepEqual(modern(''),[0,1,2,3,4,5]);
    const legacy=model({});
    assert.deepEqual(legacy('Cargoプロジェクト作成'),[]);
    assert.deepEqual(legacy('メモリ確保'),[3]);
});


test('Arabic word fallback retries only empty matches and keeps letter/punctuation/block distinctions',()=>{
    const data=[
        ['كتل impl متعدّدة',[]],
        ['هياكل',['نُسمّي الهيكل المُجمَّع','حقول متفرقة']],
        ['مترجم',['المُترجِم يؤكّد الشروط']],
        ['همزة',['أكل آخر']],
        ['فصل',['المُترجِم','يؤكّد']],
        ['رمز',['Option<T>']],
        ['literal',['نسمي الهيكل'] ]
    ];
    const make=rows=>searchEntries(rows.map(([text,blocks])=>({text,label:text,blocks})),true);
    const entries=make(data),query=q=>rankArabicSearch(rankSearch,entries,q,true,searchSegments('ar',{}));
    const hits=q=>query(q).ordered.filter(r=>!r.hidden).map(r=>r.id);
    assert.deepEqual(hits('impl متعددة'),[0]);
    assert.deepEqual(hits('المترجم يؤكد'),[2]); // not across unrelated prose blocks
    assert.deepEqual(hits('نسمي الهيكل'),[6]); // keep the existing literal match, never broaden
    assert.deepEqual(query('نسمي الهيكل'),rankSearch(entries,'نسمي الهيكل',true));
    for(const q of ['اكل اخر','Option<T>::@@@','َُِ','مريخ@@@'])assert.deepEqual(hits(q),[]);
    assert.deepEqual(hits('المُترجِم يؤكّد'),[2]);
    assert.deepEqual(hits(''),[0,1,2,3,4,5,6]);
});

test('only Arabic body-words emits the separate fallback asset, including regional tags',async t=>{
    const root=await mkdtemp(join(tmpdir(),'lume-ar-word-search-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    const locales=[['ar','ar','body-words'],['egypt','ar-EG','body-words'],['ar-body','ar','body'],['ja','ja','body-words'],['en','en',true]];
    for(const [folder] of locales){await mkdir(join(root,folder));await writeFile(join(root,folder,'index.md'),`# Reader

## مُتعدّدة impl

Text.`);}
    const read=file=>readFile(join(root,'dist-docs',file),'utf8');
    for(const base of ['/','/project/']){
        const cfg={base,entry:'/ar/',collections:locales.map(([folder,lang,search])=>({label:folder,source:folder,entry:'/'+folder+'/',lang,search,...(folder==='egypt'?{messages:{searchClear:'مسح'}}:{})}))};
        await build(cfg,root);
        for(const [folder,asset] of [['ar','search-body-words-ar'],['egypt','search-body-words-ar-localized'],['ar-body','search-body'],['ja','search-body-words'],['en','search']]){
            const html=await read(folder+'/_search/index.html');assert.ok(html.includes(base+'_lume/'+asset+'.js'));
            assert.doesNotMatch(await read(folder+'/index.html'),/<script/);
            const script=await read('_lume/'+asset+'.js');
            if(folder==='ar'||folder==='egypt')assert.match(script,/rankArabicSearch/);else assert.doesNotMatch(script,/rankArabicSearch|literalRank/);
        }
    }
});
