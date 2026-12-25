import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {build,check} from '../src/index.js';

async function fixture(t){
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-heading-aliases-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    await mkdir(path.join(root,'docs','api'),{recursive:true});
    const put=(file,text)=>writeFile(path.join(root,file),text);
    const get=file=>readFile(path.join(root,'dist-docs',file),'utf8');
    await put('docs/index.md','# Guide\n\n[New](api/render.md#streaming-options)\n');
    await put('docs/api/render.md','# renderToString\n\n## Streaming options\n\nExample[^1].\n\n## Streaming options\n\n## تثبيت\n\n<span id="raw-target"></span>\n\n[^1]: Footnote.');
    const config={source:'docs',search:'body',navigation:[{title:'Guide',pages:[{file:'index.md'}]},{title:'API',directory:'api'}]};
    return {root,put,get,config};
}
test('aliases preserve canonical IDs, source headings, search and manifest with either mode and mount',async t=>{
    const {root,put,get,config}=await fixture(t);
    for(const headingIds of ['github','safe'])for(const base of ['/','/pkg/']){
        const cfg={...config,headingIds,base};
        await build(cfg,root);
        const before=await get('api/render/index.html'),search=await get('_search/index.html'),manifest=await get('manifest.json'),guide=await get('index.html');
        assert.doesNotMatch(before,/id="raw-target"/);
        const prefix=headingIds==='safe'?'user-content-':'';
        const aliases={'api/render.md':{'function-rendertostring':'rendertostring','progressive-rendering':'streaming-options', 'old-stream':'streaming-options','old-repeat':'streaming-options-1','تجهيز':'تثبيت'}};
        await build({...cfg,headingAliases:aliases},root);
        const after=await get('api/render/index.html');
        for(const [old,current] of Object.entries(aliases['api/render.md'])){
            assert(after.includes('id="'+prefix+old+'" aria-hidden="true"'));
            assert(after.includes('id="'+prefix+current+'"'));
        }
        assert.equal(after.replace(/<span id="[^"]+" aria-hidden="true"><\/span>/g,''),before);
        assert.equal(await get('_search/index.html'),search);
        assert.equal(await get('manifest.json'),manifest);
        assert.equal(await get('index.html'),guide);
        // The alias is a checked destination for same-page, file and route links.
        await put('docs/index.md','# Guide\n\n[New](api/render.md#streaming-options)\n\n[Old](api/render.md#progressive-rendering)\n\n[Route](/api/render/#old-repeat)\n');
        const withRedirect={...cfg,headingAliases:aliases,redirects:{'/old-render/':'/api/render/#'+prefix+'progressive-rendering'}};
        await build(withRedirect,root);
        assert((await get('index.html')).includes('href="'+base+'api/render/#'+prefix+'progressive-rendering"'));
        assert((await get('index.html')).includes('href="'+base+'api/render/#'+prefix+'old-repeat"'));
        assert((await get('old-render/index.html')).includes(base+'api/render/#'+prefix+'progressive-rendering'));
        await assert.rejects(check(cfg,root),/Broken or unsafe URL/);
        await put('docs/index.md','# Guide\n\n[New](api/render.md#streaming-options)\n');
    }
});
test('invalid alias mappings fail before output and never replace a canonical or generated ID',async t=>{
    const {root,get,config}=await fixture(t);
    await build(config,root);
    const before=await get('api/render/index.html');
    const file='api/render.md', target='streaming-options';
    for(const headingAliases of [
        null,[],{},new Map([[file,{old:target}]]),{[file]:null},{[file]:{}},{'../render.md':{old:target}},
        {'api/absent.md':{old:target}},{[file]:{old:'absent'}},{[file]:{old:'raw-target'}},{[file]:{old:'second',second:target}},
        {[file]:{a:'b',b:'a'}},{[file]:{[target]:target}},{[file]:{'streaming-options-1':target}},
        {[file]:{'footnote-label':target}},{[file]:{old:'footnote-label'}},{[file]:{'user-content-fn-1':target}},
        {[file]:{'content':target}},{[file]:{'lume-content':target}},{[file]:{'lume-label-outline':target}},
        {[file]:{'user-content-old':target}},{[file]:{'old#x':target}},{[file]:{'old%20x':target}},
        {[file]:{'<script>':target}},{[file]:{'old x':target}},{[file]:{old:['streaming-options']}}
    ]){
        await assert.rejects(build({...config,headingAliases},root),/headingAliases/,JSON.stringify(headingAliases));
        assert.equal(await get('api/render/index.html'),before);
    }
    // Existing replacement option remains separate; aliases address the final ID.
    const overrides={...config,headingIds:'github',navigation:[{title:'Guide',pages:[{file:'index.md'}]},{title:'API',pages:[{file,headingOverrides:{[target]:'retained-heading'}}]}]};
    await assert.rejects(check({...overrides,headingAliases:{[file]:{old:target}}},root),/headingAliases target/);
    // The source's new slug is available as an explicit alias to the retained old slug.
    await build({...overrides,headingAliases:{[file]:{[target]:'retained-heading'}}},root);
    const html=await get('api/render/index.html');
    assert.match(html,/<h2 id="retained-heading"><span id="streaming-options" aria-hidden="true"><\/span>Streaming options<\/h2>/);
});
test('aliases are scoped to a collection, including explicit cross-version links',async t=>{
    const {root,put,get,config}=await fixture(t);
    await mkdir(path.join(root,'history','api'),{recursive:true});
    await put('history/index.md','# Previous\n');
    await put('history/api/render.md','# renderToString\n\n## Progressive rendering\n\nOld version.');
    const collections=[{label:'Latest',source:'docs',entry:'/current/',headingAliases:{'api/render.md':{'progressive-rendering':'streaming-options'}}},{label:'Prior',source:'history',entry:'/history/',noindex:true}];
    await put('docs/index.md','# Guide\n\n[Latest](api/render.md#progressive-rendering)\n\n[Prior](/history/api/render/#progressive-rendering)\n');
    const cfg={entry:'/current/',base:'/pkg/',headingIds:'github',search:'body',collections};
    await build(cfg,root);
    const now=await get('current/api/render/index.html'),past=await get('history/api/render/index.html');
    assert.match(now,/<h2 id="streaming-options"><span id="progressive-rendering" aria-hidden="true"><\/span>/);
    assert.match(past,/<h2 id="progressive-rendering">Progressive rendering<\/h2>/);
    assert.doesNotMatch(past,/id="streaming-options"/);
    const index=await get('current/index.html');
    assert.match(index,/href="\/pkg\/current\/api\/render\/#progressive-rendering"/);
    assert.match(index,/href="\/pkg\/history\/api\/render\/#progressive-rendering"/);
    assert.doesNotMatch(await get('history/_search/index.html'),/streaming-options/);
    await assert.rejects(check({...cfg,headingAliases:{'api/render.md':{old:'streaming-options'}}},root),/headingAliases belongs/);
    const invalid=structuredClone(cfg);invalid.collections[1].headingAliases={'api/render.md':{old:'streaming-options'}};
    await assert.rejects(check(invalid,root),/headingAliases target/);
});
