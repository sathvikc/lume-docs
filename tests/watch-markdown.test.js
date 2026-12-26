import test from 'node:test';
import assert from 'node:assert/strict';
import {makeWatchMarkdownCache,enableWatchMarkdown,disableWatchMarkdown,watchMarkdown} from '../src/watch-markdown.js';

test('watch Markdown reuse requires exact text and footer mode, never shares mutable nodes',async()=>{
    const cache=makeWatchMarkdownCache();let parses=0;
    const parse=(body,footer=false)=>cache.parse(body,footer,()=>({children:[{value:body,footer}],parse:++parses}));
    cache.begin();const first=await parse('alpha');first.children[0].value='mutated';
    const duplicate=await parse('alpha');
    assert.deepEqual(duplicate,{children:[{value:'alpha',footer:false}],parse:1});
    duplicate.children[0].value='also mutated';
    assert.equal((await parse('alpha')).children[0].value,'alpha');
    assert.equal((await parse('alpha',true)).parse,2);
    assert.equal((await parse('bravo')).parse,3);
    cache.finish();
    cache.begin();assert.equal((await parse('alpha')).parse,1);cache.finish();
    cache.begin();assert.equal((await parse('bravo')).parse,4);
});

test('full and failed scans retain hot entries; successful scans prune unused text',async()=>{
    const cache=makeWatchMarkdownCache(2,1024);let parses=0;
    const parse=body=>cache.parse(body,false,()=>({body,parse:++parses}));
    cache.begin();await parse('a');await parse('b');await parse('c');cache.finish();
    cache.begin();assert.equal((await parse('c')).parse,4); // full, not admitted
    // Simulate failed scan: begin the next scan without finish.
    cache.begin();assert.equal((await parse('a')).parse,1);assert.equal((await parse('b')).parse,2);cache.finish();
    cache.begin();assert.equal((await parse('a')).parse,1);cache.finish();
    cache.begin();assert.equal((await parse('d')).parse,5);assert.equal((await parse('d')).parse,5);
});

test('payload limits skip oversized trees and watch session scope is explicit',async()=>{
    const cache=makeWatchMarkdownCache(10,64);let parses=0;
    const parse=body=>cache.parse(body,false,()=>({body,parse:++parses}));
    const large='x'.repeat(80);
    assert.equal((await parse(large)).parse,1);assert.equal((await parse(large)).parse,2);
    assert.equal((await parse('small')).parse,3);assert.equal((await parse('small')).parse,3);
    const config=Object.freeze({});
    assert.equal(watchMarkdown(config),undefined);
    enableWatchMarkdown(config);assert.ok(watchMarkdown(config));assert.equal(watchMarkdown({}),undefined);
    disableWatchMarkdown(config);assert.equal(watchMarkdown(config),undefined);
    assert.doesNotThrow(()=>enableWatchMarkdown('unused'));
});

import {mkdtemp,mkdir,writeFile,readFile,readdir,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {build} from '../src/index.js';

test('cached shared content still gets fresh metadata, collection routes, heading aliases, RTL and theme callbacks',async t=>{
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-watch-markdown-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    const body='# Shared\n\n[Guide](guide.md#steps)\n\n---\n\n<!-- lume:nav -->\n**Next: [Guide](guide.md)**\n<!-- /lume:nav -->\n';
    const guide='# Guide\n\n## Steps\n\nText[^1].\n\n<script>alert(1)</script>\n\n```js\nconst value = 1;\n```\n\n[^1]: Footnote.\n';
    for(const [dir,title] of [['latest','New'],['history','Old']]){
        await mkdir(path.join(root,dir));
        await writeFile(path.join(root,dir,'index.md'),'---\ntitle: '+title+'\n---\n'+body);
        await writeFile(path.join(root,dir,'guide.md'),guide);
    }
    let pageLinks=0,highlights=0;
    const config={base:'/pkg/',entry:'/current/',frontmatter:true,search:'body',theme:{
        pageLinks(){pageLinks++;return [{text:'Source',href:'https://example.org/'}];},
        highlightCode({code}){highlights++;return [{text:code,className:'lume-syntax-test'}];}
    },collections:[
        {label:'Latest',source:'latest',entry:'/current/',headingIds:'github',headingAliases:{'guide.md':{old:'steps'}},navigation:[{title:'Start',pages:[{file:'index.md'},{file:'guide.md'}]}]},
        {label:'History',source:'history',entry:'/history/',headingIds:'safe',lang:'ar',dir:'rtl'}
    ]};
    const output=path.join(root,'dist-docs'),snapshot=async(dir=output,relative='')=>{
        const files={};for(const item of await readdir(dir,{withFileTypes:true})){
            const file=path.join(dir,item.name),name=path.join(relative,item.name);
            if(item.isDirectory())Object.assign(files,await snapshot(file,name));
            else files[name]=await readFile(file,'utf8');
        }return files;
    };
    enableWatchMarkdown(config);
    const cache=watchMarkdown(config);
    cache.begin();await build(config,root);cache.finish();const first=await snapshot();
    cache.begin();await build(config,root);cache.finish();assert.deepEqual(await snapshot(),first);
    assert.equal(pageLinks,8);assert.equal(highlights,4);
    disableWatchMarkdown(config);
    await build(config,root);assert.deepEqual(await snapshot(),first);
    const newer=first['current/index.html'],older=first['history/index.html'];
    assert.match(newer,/href="\/pkg\/current\/guide\/#steps"/);assert.match(older,/href="\/pkg\/history\/guide\/#user-content-steps"/);
    assert.doesNotMatch(newer,/<strong>Next:/);assert.match(older,/<strong>Next:/);
    assert.match(first['current/guide/index.html'],/id="old" aria-hidden="true"/);
    assert.match(first['history/guide/index.html'],/<pre tabindex="0" dir="ltr"/);
    assert.doesNotMatch(first['current/guide/index.html'],/<script>alert/);
});
