import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,readdir,rm,symlink} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {check,build} from '../src/index.js';

async function fixture(t){
    const root=await mkdtemp(join(tmpdir(),'lume-directory-nav-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    const write=async(file,body)=>{const full=join(root,'docs',file);await mkdir(dirname(full),{recursive:true});await writeFile(full,body);};
    for(const [file,body] of [
        ['index.md','# Start\n\n[Advanced](guide/more-topics/advanced.md#example)'],
        ['guide/z-end.md','# Last'],
        ['guide/README.md','# Introduction'],
        ['guide/a-first.md','# First'],
        ['guide/more-topics/advanced.md','# Advanced\n\n## Example\n\n[Start](../../index.md)'],
        ['guide/more-topics/README.md','# More'],
        ['guide/assets/picture.png','fake image bytes'],
        ['reference.md','# API reference']
    ])await write(file,body);
    const read=file=>readFile(join(root,'dist-docs',file),'utf8');
    const snapshot=async(dir=join(root,'dist-docs'),prefix='')=>{
        const files={};for(const entry of await readdir(dir,{withFileTypes:true})){
            if(entry.isDirectory())Object.assign(files,await snapshot(join(dir,entry.name),prefix+entry.name+'/'));
            else files[prefix+entry.name]=await readFile(join(dir,entry.name));
        }return files;
    };
    return {root,write,read,snapshot};
}
const manual=[{title:'Start',pages:[{file:'index.md'}]},{title:'Guide',open:true,pages:[
    {file:'guide/README.md'},{file:'guide/a-first.md'},{file:'guide/z-end.md'},
    {title:'More topics',pages:[{file:'guide/more-topics/README.md'},{file:'guide/more-topics/advanced.md'}]}
]},{title:'Reference',pages:[{file:'reference.md'}]}];
const automatic=[manual[0],{title:'Guide',directory:'guide',open:true},manual[2]];

test('directory navigation is exactly the equivalent manual group and automatically includes new pages',async t=>{
    const {root,write,read,snapshot}=await fixture(t);
    for(const base of ['/','/project/']){
        const config={base,search:'body',navigation:manual};
        await build(config,root);const before=await snapshot();
        await build({...config,navigation:automatic},root);assert.deepEqual(await snapshot(),before);
        const page=await read('guide/more-topics/advanced/index.html');
        assert.match(page,/<details open><summary>Guide<\/summary>/);
        assert.match(page,/<details open><summary>More topics<\/summary>/);
        assert.match(page,new RegExp('href="'+base+'guide/more-topics/advanced/" aria-current="page">Advanced'));
        assert.match(page,/class="pager"/);assert.doesNotMatch(page,/<script/);
        assert.doesNotMatch(page,/<summary>Assets<\/summary>/);
    }
    await write('guide/b-new.md','---\ntitle: New guide\n---\n\n## Details');
    await assert.rejects(check({navigation:manual},root),/missing from navigation/);
    const cfg={frontmatter:true,navigation:automatic,base:'/project/',search:true};
    assert.equal((await check(cfg,root)).pages,8);await build(cfg,root);
    assert.match(await read('guide/b-new/index.html'),/aria-current="page">New guide/);
    const html=await read('guide/a-first/index.html');
    assert.match(html,/class="pager"[\s\S]*href="\/project\/guide\/b-new\/">/);
    assert.match(await read('_search/index.html'),/href="\/project\/guide\/b-new\/#user-content-details"/);
});

test('directory groups reject ambiguous, escaping, empty, overlapping and uncovered entries before replacing output',async t=>{
    const {root,write,snapshot}=await fixture(t);await build({navigation:automatic},root);const before=await snapshot();
    const cases=[
        [{title:'Bad',directory:'../docs'}],[{title:'Bad',directory:'/guide'}],[{title:'Bad',directory:'guide/'}],
        [{title:'Bad',directory:'guide\\x'}],[{title:'Bad',directory:'missing'}],[{title:'Bad',directory:'guide/assets'}],
        [{title:'Bad',directory:'guide',pages:[{file:'index.md'}]}],
        [...automatic,{title:'Duplicate',directory:'guide/more-topics'}],
        [...automatic,{title:'Duplicate',pages:[{file:'guide/README.md'}]}],
        [{title:'Incomplete',directory:'guide'}]
    ];
    for(const navigation of cases){await assert.rejects(build({navigation},root));assert.deepEqual(await snapshot(),before);}
    await write('guide/a/b/c/d/e/f/g/h/deep.md','# Deep');
    await assert.rejects(check({navigation:automatic},root),/at most eight/);
    await rm(join(root,'docs/guide/a'),{recursive:true});
    await symlink(join(root,'docs/guide/README.md'),join(root,'docs/guide/unsafe.md'));
    await assert.rejects(check({navigation:automatic},root),/Symlink/);
});

test('root and nested directory groups use only the owning collection inventory',async t=>{
    const {root,write,read}=await fixture(t);
    await mkdir(join(root,'other','guide'),{recursive:true});
    await writeFile(join(root,'other/index.md'),'# Other');
    await writeFile(join(root,'other/guide/other.md'),'# Other guide');
    const cfg={base:'/site/',entry:'/current/',collections:[
        {label:'Current',source:'docs',entry:'/current/',navigation:[{title:'All current',directory:'.'}]},
        {label:'Old',source:'other',entry:'/old/',navigation:[{title:'Old docs',pages:[{file:'index.md'},{title:'Guides',directory:'guide'}]}]}
    ]};
    await build(cfg,root);
    const current=await read('current/guide/a-first/index.html'),old=await read('old/guide/other/index.html');
    assert.match(current,/href="\/site\/current\/guide\/a-first\/" aria-current="page"/);
    assert.doesNotMatch(current,/Other guide/);
    assert.match(old,/<summary>Guides<\/summary>/);
    assert.match(old,/href="\/site\/old\/guide\/other\/" aria-current="page"/);
    assert.doesNotMatch(old,/API reference/);
    await write('guide/index.md','# Also an index');
    await assert.rejects(check(cfg,root),/collision/i);
});
