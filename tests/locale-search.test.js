import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import vm from 'node:vm';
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
    function model(intl){
        const rows=[
            ['Cargoでプロジェクトを作成する',[]],
            ['所有権と関数',[]],
            ['定数',['const キーワードで宣言する。']],
            ['メモリ確保',[]],
            ['関数',['メモリを確保する。']],
            ['その他',['Cargoの話。','プロジェクトを作成する。']]
        ].map(([heading,blocks],i)=>({i,hidden:false,textContent:heading,querySelector:()=>({textContent:'› '+heading}),getAttribute:()=>JSON.stringify(blocks)}));
        const input={value:'',addEventListener(_,fn){this.filter=fn;},focus(){this.focused=true;}},clear={addEventListener(_,fn){this.click=fn;}},status={},controls={hidden:true};
        const list={children:[...rows],getAttribute:()=> 'ja',append(...items){this.children=items;}};
        vm.runInNewContext(script,{Intl:intl,document:{getElementById:id=>({'search-controls':controls,'search-query':input,'search-status':status,'search-results':list,'search-clear':clear})[id]}});
        const query=q=>{input.value=q;input.filter();return list.children.filter(r=>!r.hidden).map(r=>r.i);};
        return {query,clear,input,list};
    }
    const modern=model(Intl);
    assert.deepEqual(modern.query('Cargoプロジェクト作成'),[0]);
    assert.deepEqual(modern.query('所有権関数'),[1]);
    assert.deepEqual(modern.query('constキーワード宣言'),[2]);
    assert.deepEqual(modern.query('メモリ確保'),[3]); // don't broaden an existing literal hit
    assert.deepEqual(modern.query('Cargo::@@@プロジェクト'),[]);
    assert.deepEqual(modern.query('!!!'),[]);
    assert.deepEqual(modern.query('Ｃａｒｇｏ'),[0,5]); // NFKC, same previous order
    modern.clear.click();assert.deepEqual(modern.list.children.map(r=>r.i),[0,1,2,3,4,5]);assert.ok(modern.input.focused);
    const legacy=model({});
    assert.deepEqual(legacy.query('Cargoプロジェクト作成'),[]);
    assert.deepEqual(legacy.query('メモリ確保'),[3]);
});
