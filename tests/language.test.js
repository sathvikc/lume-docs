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
