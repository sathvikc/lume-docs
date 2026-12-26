import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {build,check} from '../src/index.js';

async function fixture(t){
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-version-topics-'));t.after(()=>rm(root,{recursive:true,force:true}));
    const collections=[
        {label:'Current',source:'current',entry:'/current/',lang:'en'},
        {label:'Old',source:'old',entry:'/old/',lang:'en',noindex:true},
        {label:'Missing',source:'missing',entry:'/missing/',lang:'en'},
        {label:'Arabic',source:'ar',entry:'/ar/',lang:'ar',dir:'rtl'},
        {label:'Arabic old',source:'ar-old',entry:'/ar-old/',lang:'ar',dir:'rtl',noindex:true},
        {label:'Catalogue',source:'catalogue',entry:'/catalogue/',versioned:false}
    ];
    for(const c of collections){await mkdir(path.join(root,c.source));await writeFile(path.join(root,c.source,'index.md'),'# '+c.label+' introduction\n');}
    for(const [file,body] of [
        ['current/new.md','# Same topic\n\nCurrent topic.'],['current/old.md','# Different topic\n'],
        ['old/old.md','# Same topic\n\nOld topic.'],['old/new.md','# Reused filename\n'],
        ['missing/new.md','# Another unrelated topic\n'],
        ['ar/new.md','# موضوع\n'],['ar-old/old.md','# موضوع\n']
    ])await writeFile(path.join(root,file),body);
    const config={base:'/',entry:'/current/',search:true,collections,translations:[
        ['/current/new/','/ar/new/'],['/old/old/','/ar-old/old/']
    ],redirects:{'/retired/':'/current/new/'}};
    const versionTopics=[['/current/new/','/old/old/'],['/ar/new/','/ar-old/old/']];
    const read=route=>readFile(path.join(root,'dist-docs',route.replace(/^\//,''),'index.html'),'utf8');
    return {root,config,versionTopics,read};
}
const versions=html=>html.match(/<nav[^>]*class="versions[^"]*"[^>]*>[\s\S]*?<\/nav>/)?.[0]??'';
test('explicit topics are reciprocal, override reused filenames, preserve missing fallback and language choices',async t=>{
    const {root,config,versionTopics,read}=await fixture(t);
    for(const base of ['/','/pkg/']){
        const baseline={...config,base};await build(baseline,root);
        const before=await read('/current/new/'),redirect=await read('/retired/'),oldSearch=await read('/old/_search/');
        assert.ok(versions(before).includes('href="'+base+'old/new/">Old</a>'));
        await build({...baseline,versionTopics},root);
        const current=await read('/current/new/'),old=await read('/old/old/'),missing=await read('/missing/new/');
        const menu=versions(current),back=versions(old);
        assert.ok(menu.includes('href="'+base+'old/old/">Old</a>'));
        assert.ok(back.includes('href="'+base+'current/new/">Current</a>'));
        assert.ok(menu.includes('href="'+base+'missing/">Missing (introduction)</a>'));
        assert.ok(menu.includes('href="'+base+'current/new/" aria-current="page"'));
        assert.doesNotMatch(menu,/Arabic|Catalogue/);
        assert.match(old,/<meta name="robots" content="noindex">/);
        assert.ok(versions(missing).includes('href="'+base+'current/">Current (introduction)</a>'));
        assert.ok(versions(await read('/current/old/')).includes('href="'+base+'old/">Old (introduction)</a>'));
        assert.ok(versions(await read('/old/new/')).includes('href="'+base+'current/">Current (introduction)</a>'));
        const ar=await read('/ar/new/');
        assert.ok(versions(ar).includes('href="'+base+'ar-old/old/">Arabic old</a>'));
        assert.doesNotMatch(versions(ar),/>Current|>Old|>Missing/);
        assert.ok(ar.includes('href="'+base+'current/new/" lang="en" hreflang="en"'));
        assert.ok(current.includes('href="'+base+'ar/new/" lang="ar" hreflang="ar"'));
        assert.equal(current.replace(versions(current),''),before.replace(versions(before),''));
        assert.equal(await read('/retired/'),redirect);assert.equal(await read('/old/_search/'),oldSearch);
        assert.equal(versions(await read('/catalogue/')),'');
    }
});
test('topic groups reject missing, ambiguous, cross-language, unversioned and nonpage references before output',async t=>{
    const {root,config,versionTopics,read}=await fixture(t);await build({...config,versionTopics},root);
    const before=await read('/current/new/');
    for(const invalid of [
        null,[],{},[['/current/new/']],[[null,'/old/old/']],
        [['/current/new/','https://example.org/']],[['/current/new/','/old/old/#heading']],
        [['/current/new/','/old/old/'],['/current/new/','/missing/new/']],
        [['/current/new/','/current/old/']],[['/current/new/','/ar/new/']],
        [['/current/new/','/catalogue/']],[['/current/new/','/retired/']],
        [['/current/new/','/old/_search/']],[['/current/new/','/old/absent/']]
    ]){
        await assert.rejects(build({...config,versionTopics:invalid},root),/versionTopics/,JSON.stringify(invalid));
        assert.equal(await read('/current/new/'),before);
    }
    await assert.rejects(check({source:'current',versionTopics},root),/requires collections/);
    await assert.rejects(check({...config,collections:config.collections.map((c,i)=>i?c:{...c,versionTopics})},root),/belongs in the site config/);
});
