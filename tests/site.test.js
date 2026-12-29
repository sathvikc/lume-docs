import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,mkdir,writeFile,readFile,rm,symlink,readdir,stat,rename } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { get } from 'node:http';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {legacyDestination} from '../src/legacy-spa.js';
import {searchEntries,rankSearch,searchStatus} from '../src/search-client.js';
import { build,check } from '../src/index.js';
import { fingerprintPath } from '../src/watch-preview.js';
const withoutRefresh=html=>html.replace(/<script data-lume-preview-refresh>[\s\S]*?<\/script>\n/,'');
async function fixture(t){
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-docs-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    await mkdir(path.join(root,'docs','guide'),{recursive:true});
    const set=(f,s)=>writeFile(path.join(root,'docs',f),s);
    await set('index.md','# Home & hello\n\n[Read](guide/setup.md#run)\n\n<script>alert(1)</script>\n\n\`<script>\`\n\n| A | B |\n| - | - |\n| 1 | 2 |');
    await set('guide/setup.md','# Setup\n\n## Run\n\n[Home](../index.md)\n\n## Run\n');
    return {root,set};
}
test('builds deterministic static pages, links, headings and inert content at subpath',async t=>{
    const {root}=await fixture(t), cfg={base:'/project/',siteUrl:'https://example.invalid/project/'};
    assert.equal((await check(cfg,root)).pages,2);
    assert.deepEqual((await readdir(root)).sort(),['docs']);
    await build(cfg,root);
    const read=f=>readFile(path.join(root,'dist-docs',f),'utf8');
    const home=await read('index.html'), guide=await read('guide/setup/index.html');
    assert.match(home,/Home &amp; hello/);assert.match(home,/<table tabindex="0">/);assert.doesNotMatch(home,/<script>/);assert.match(home,/&#x3C;script>/);
    assert.match(home,/href="\/project\/guide\/setup\/#user-content-run"/);
    assert.match(home,/href="https:\/\/example.invalid\/project\/"/);assert.match(guide,/id="user-content-run-1"/);
    assert.match(home,/aria-current="page"/);assert.match(home,/rel="stylesheet"/);assert.doesNotMatch(home,/<\/title>,/);
    await build(cfg,root);assert.equal(await read('index.html'),home);
});
test('rejects unsafe URLs, missing anchors, and leaves last valid build intact',async t=>{
    const {root,set}=await fixture(t);await build({},root);
    const old=await readFile(path.join(root,'dist-docs/index.html'));
    for(const link of ['https:example.invalid','https:/example.invalid','//example.invalid','javascript:alert%281%29','guide/setup.md#nope','guide%2fsetup.md','missing.md','https:///bad']){
      await set('index.md','# Test\n\n[x]('+link+')');
      await assert.rejects(build({},root),/Broken or unsafe URL/);
      assert.deepEqual(await readFile(path.join(root,'dist-docs/index.html')),old);
    }
});
test('links cannot climb above the source and accidentally match a page, asset or pinned file',async t=>{
    const {root,set}=await fixture(t);
    await set('logo.png','synthetic');
    const cfg={frontmatter:true,base:'/pkg/',githubSource:{repository:'owner/project',commit:'a'.repeat(40),externalFiles:['LICENSE']}};
    await set('guide/setup.md','# Setup\n\n## Run\n\n[Home](../index.md)\n\n![Logo](../logo.png)\n\n[License](../LICENSE)');
    await build(cfg,root);
    const read=()=>readFile(path.join(root,'dist-docs/index.html'));
    const previous=await read();
    for(const link of ['[Home](../index.md)','[Home](%2e./index.md)','[Home](/../index.md)',
        '![Logo](guide/../../logo.png)','[License](../LICENSE)',
        '---\nlayout: home\nfeatures: [{title: Home, link: ../index.md}]\n---']){
        await set('index.md',link);
        await assert.rejects(check(cfg,root),/Broken or unsafe URL in index.md/);
        await assert.rejects(build(cfg,root),/Broken or unsafe URL in index.md/);
        assert.deepEqual(await read(),previous);
    }
});

test('refuses collisions, overlap, symlink and unowned output',async t=>{
    const {root,set}=await fixture(t);
    await assert.rejects(check({outDir:'docs'},root),/separate/);
    await assert.rejects(check({source:'../x'},root),/Invalid project path/);
    await set('README.md','# Collision');await assert.rejects(check({},root),/collision/);
    await rm(path.join(root,'docs/README.md'));await writeFile(path.join(root,'sentinel.txt'),'synthetic private data');await symlink(path.join(root,'sentinel.txt'),path.join(root,'docs/private.txt'));await assert.rejects(check({},root),/Symlink/);
    await rm(path.join(root,'docs/private.txt'));await mkdir(path.join(root,'dist-docs'));await writeFile(path.join(root,'dist-docs/preserve'),'safe');
    await assert.rejects(build({},root),/Refusing/);assert.equal(await readFile(path.join(root,'dist-docs/preserve'),'utf8'),'safe');
});

test('GFM footnote ref and return links target generated anchors',async t=>{
    const {root,set}=await fixture(t);
    await set('index.md','# Home\n\nA note[^n]\n\n[^n]: Explanation');
    await build({},root);
    const html=await readFile(path.join(root,'dist-docs/index.html'),'utf8');
    assert.match(html,/href="\/#user-content-user-content-fn-n"/);
    assert.match(html,/id="user-content-user-content-fn-n"/);
    assert.match(html,/href="\/#user-content-user-content-fnref-n"/);
});

test('repeated Unicode GFM footnotes retain both directions and the accessible label',async t=>{
    const {root,set}=await fixture(t);
    const body='# Home\n\nSee[^café] and again[^café]. Another[^n].\n\n[^café]: Note\n[^n]: Other';
    // This heading duplicates a sanitized ID in safe mode. In GitHub mode
    // it is distinct and must not steal the generated reference.
    await set('index.md',body+'\n\n## user-content-fn-n');
    await assert.rejects(check({},root),/Duplicate ID/);
    for(const headingIds of ['github','safe']){
        if(headingIds==='safe')await set('index.md',body);
        await build({base:'/pkg/',headingIds},root);
        const html=await readFile(path.join(root,'dist-docs/index.html'),'utf8');
        const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
        const links=[...html.matchAll(/href="\/pkg\/#([^"]+)"/g)];
        assert.equal(links.length,6);
        assert.ok(links.some(([,hash])=>hash==='user-content-user-content-fn-n'));
        for(const [,hash] of links)assert.ok(ids.has(decodeURIComponent(hash)),hash);
        const labels=[...html.matchAll(/aria-describedby="([^"]+)"/g)];
        assert.equal(labels.length,3);
        for(const [,label] of labels)assert.ok(ids.has(label),label);
    }
});

test('output ownership, permission and exclusive builds',async t=>{
    const {root}=await fixture(t), out=path.join(root,'dist-docs'), marker=path.join(out,'.lume-docs-output');
    const results=await Promise.allSettled([build({},root),build({},root)]);
    assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
    assert.match(results.find(r=>r.status==='rejected').reason.message,/Another build/);
    if(process.platform!=='win32')assert.equal((await stat(out)).mode&0o777,0o755);
    const old=await readFile(path.join(out,'index.html'));
    await writeFile(marker,'wrong');
    await assert.rejects(build({},root),/Refusing/);
    assert.deepEqual(await readFile(path.join(out,'index.html')),old);
    await rm(marker);await writeFile(path.join(root,'sentinel.txt'),'lume-docs\n');
    await symlink(path.join(root,'sentinel.txt'),marker);
    await assert.rejects(build({},root),/Refusing/);
    await rename(out,path.join(root,'saved'));
    await symlink(path.join(root,'saved'),out);
    await assert.rejects(build({},root),/Symlink/);
    assert.deepEqual(await readFile(path.join(root,'saved/index.html')),old);
    assert.equal(await readFile(path.join(root,'sentinel.txt'),'utf8'),'lume-docs\n');
});

test('preview never serves symlinked 404 or invalid ownership',async t=>{
    const {root}=await fixture(t);
    await build({},root);
    const sentinel=path.join(root,'sentinel.txt'), out=path.join(root,'dist-docs');
    await writeFile(sentinel,'DO_NOT_EXPOSE_SYNTHETIC_SENTINEL');
    const cli=fileURLToPath(new URL('../src/cli.js',import.meta.url));
    const child=spawn(process.execPath,[cli,'preview','4197'],{cwd:root,stdio:['ignore','pipe','pipe']});
    t.after(()=>{child.kill();});
    await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('exit',reject);});
    const expected=await readFile(path.join(out,'404.html'),'utf8');
    const missing=await fetch('http://127.0.0.1:4197/missing/deep/?q=PRIVATE_SENTINEL');
    assert.equal(missing.status,404);assert.equal(await missing.text(),expected);
    assert.doesNotMatch(expected,/PRIVATE_SENTINEL/);
    assert.match(expected,/name="robots" content="noindex"/);
    assert.doesNotMatch(expected,/_search\//); // search not enabled
    const head=await fetch('http://127.0.0.1:4197/missing/deep/',{method:'HEAD'});
    assert.equal(head.status,404);assert.equal(await head.text(),'');
    const invalid=await fetch('http://127.0.0.1:4197/%2fmissing');
    assert.equal(invalid.status,404);assert.doesNotMatch(await invalid.text(),/href=/);
    await rm(path.join(out,'404.html')); await symlink(sentinel,path.join(out,'404.html'));
    for(const route of ['/missing/','/404.html']){
        const r=await fetch('http://127.0.0.1:4197'+route);
        assert.equal(r.status,404); assert.doesNotMatch(await r.text(),/DO_NOT_EXPOSE/);
    }
    await writeFile(path.join(out,'.lume-docs-output'),'wrong');
    assert.equal((await fetch('http://127.0.0.1:4197/')).status,404);
});

test('replacement rollback restores the site or preserves backup on conflict',async t=>{
    const {root}=await fixture(t), out=path.join(root,'dist-docs');
    const {ownedOutput,replaceOutput}=await import('../src/output.js');
    await build({},root);
    const original=await readFile(path.join(out,'index.html'));
    const stage=await mkdtemp(path.join(root,'.test-stage-'));
    // A failed final move with no conflicting output restores the old site.
    await assert.rejects(replaceOutput(root,out,stage,await ownedOutput(out),async(a,b)=>{
        if(a===stage)throw Error('Synthetic move failure');
        return rename(a,b);
    }),/Synthetic move failure/);
    assert.deepEqual(await readFile(path.join(out,'index.html')),original);
    // A competing output appears at the final move. Never overwrite it,
    // nor delete the last good site when automatic rollback cannot proceed.
    await assert.rejects(replaceOutput(root,out,stage,await ownedOutput(out),async(a,b)=>{
        if(a===stage){
            await mkdir(out);
            await writeFile(path.join(out,'preserve'),'unrelated');
            throw Error('Synthetic output conflict');
        }
        return rename(a,b);
    }),/previous site preserved at/);
    assert.equal(await readFile(path.join(out,'preserve'),'utf8'),'unrelated');
    const backup=(await readdir(root)).find(f=>f.startsWith('.lume-old-'));
    assert.deepEqual(await readFile(path.join(root,backup,'site/index.html')),original);
});

test('pinned GitHub source links resolve locally or to explicit external files',async t=>{
    const {root,set}=await fixture(t);
    const githubSource={repository:'owner/project',commit:'a'.repeat(40),refs:['feature/docs'],externalFiles:['SECURITY.md','examples/demo.js']};
    const original='https://github.com/owner/project/blob/feature/docs/';
    const pinned='https://github.com/owner/project/blob/'+githubSource.commit+'/';
    const c={base:'/demo/',githubSource};
    await set('index.md','# Home\n\n[Guide]('+original+'guide/setup.md#run)\n\n[Security](SECURITY.md)\n\n[Example]('+original+'examples/demo.js#L12)\n\n[Other branch](https://github.com/owner/project/blob/main/README.md)\n\n![Logo](guide/logo.png)\n\n[Text](guide/file.txt)');
    // Synthetic image bytes are copied, not interpreted by the generator.
    await writeFile(path.join(root,'docs/guide/logo.png'),Buffer.from([1,2,3]));
    await writeFile(path.join(root,'docs/guide/file.txt'),'example');
    await build(c,root);
    const html=await readFile(path.join(root,'dist-docs/index.html'),'utf8');
    assert.match(html,/href="\/demo\/guide\/setup\/#user-content-run"/);
    assert.ok(html.includes('href="'+pinned+'SECURITY.md"'));
    assert.ok(html.includes('href="'+pinned+'examples/demo.js#L12"'));
    assert.ok(html.includes('href="'+pinned+'index.md"'));
    assert.ok(html.includes('href="https://github.com/owner/project/blob/main/README.md"'));
    assert.ok(html.includes('src="/demo/guide/logo.png"'));
    assert.ok(html.includes('href="/demo/guide/file.txt"'));
    assert.deepEqual(await readFile(path.join(root,'dist-docs/guide/logo.png')),Buffer.from([1,2,3]));
    await set('index.md','# Home\n\n[Unknown]('+original+'typo.md)');
    await assert.rejects(check(c,root),/Broken or unsafe URL/);
    await set('index.md','# Home\n\n[Bad anchor]('+original+'guide/setup.md#nope)');
    await assert.rejects(check(c,root),/Broken or unsafe URL/);
    await set('index.md','# Home\n\n[Encoded slash]('+original+'guide%2fsetup.md)');
    await assert.rejects(check(c,root),/Broken or unsafe URL/);
    await assert.rejects(check({githubSource:{...githubSource,commit:'main'}},root),/full commit SHA/);
    await assert.rejects(check({githubSource:{...githubSource,externalFiles:['../secret']}},root),/safe paths/);
});

test('explicit routes, grouped reading order and legacy redirects preserve safe destinations',async t=>{
    const {root,set}=await fixture(t);
    await set('index.md','# Home\n\n## Content\n\n[Guide](guide/setup.md#run)\n\n---\n\n<!-- lume:nav -->\n\n[Old next](guide/setup.md)\n\n<!-- /lume:nav -->');
    const navigation=[{title:'Guides',pages:[{title:'Start',file:'index.md',route:'/docs/'},{title:'Setup',file:'guide/setup.md',route:'/docs/install/'}]}];
    const config={entry:'/docs/',base:'/project/',headingIds:'github',navigation,redirects:{'/old/':'/docs/install/#run'}};
    await build(config,root);
    const get=f=>readFile(path.join(root,'dist-docs',f),'utf8');
    const home=await get('docs/index.html'), old=await get('old/index.html');
    assert.match(home,/id="content"/);assert.match(home,/id="lume-content"/);
    assert.match(home,/href="\/project\/docs\/install\/#run"/);
    assert.match(home,/<summary>Guides<\/summary>/);assert.doesNotMatch(home,/Old next/);
    assert.match(old,/Content-Security-Policy/);assert.match(old,/sha256-/);
    assert.match(old,/url=\/project\/docs\/install\/#run/);
    for(const redirects of [{'/docs/':'/docs/install/'},{'/old/':'https://example.invalid/'},{'/old/':'//other/'},{'/old/':'/docs/install/#missing'},{'/old/':'/other/'},{'/../':'/docs/'}])
        await assert.rejects(check({...config,redirects},root),/collision|Redirect|redirect/);
    await assert.rejects(check({...config,navigation:[{title:'x',pages:[navigation[0].pages[0]]}]},root),/missing from navigation/);
    await assert.rejects(check({...config,entry:'/missing/'},root),/Entry route not found/);
});

test('restricted Markdown disclosures preserve code without enabling raw HTML',async t=>{
    const {root,set}=await fixture(t);
    await set('index.md','# Home\n\n<details>\n<summary>Show finished code</summary>\n\n\`\`\`html\n<script>alert(1)</script>\n\`\`\`\n\n</details>\n\n<details open onclick="alert(2)">\n<summary>Unsafe</summary>\n\n</details>\n\n<script>alert(3)</script>');
    await build({},root);
    const html=await readFile(path.join(root,'dist-docs/index.html'),'utf8');
    assert.match(html,/<details>\s*<summary>Show finished code<\/summary>/);
    assert.match(html,/&#x3C;script>alert\(1\)/);
    assert.doesNotMatch(html,/<script>|onclick=|Unsafe/);
});

test('version collections isolate links, assets, source provenance and fallback navigation',async t=>{
    const {root}=await fixture(t);
    await mkdir(path.join(root,'old'));
    const latest={label:'2.0 (latest)',source:'docs',entry:'/docs/',githubSource:{repository:'owner/repo',commit:'a'.repeat(40)}};
    const old={label:'1.0',source:'old',entry:'/docs/1.0/',noindex:true,githubSource:{repository:'owner/repo',commit:'b'.repeat(40)}};
    await writeFile(path.join(root,'docs/index.md'),'# Latest\n\n[Guide](guide/setup.md#run)\n\n[Old](/docs/1.0/)\n\n[Download](file.txt)');
    await writeFile(path.join(root,'old/index.md'),'# Old\n\n[Download](file.txt)');
    await writeFile(path.join(root,'docs/file.txt'),'latest');
    await writeFile(path.join(root,'old/file.txt'),'old');
    // Same logical page source name in both collections, but only latest has guide.
    const config={base:'/project/',entry:'/docs/',headingIds:'github',collections:[latest,old],redirects:{'/old/':'/docs/1.0/'}};
    const result=await build(config,root);
    assert.equal(result.pages,3);assert.equal(result.assets,2);
    const read=f=>readFile(path.join(root,'dist-docs',f),'utf8');
    const guide=await read('docs/guide/setup/index.html'), intro=await read('docs/index.html'), oldIntro=await read('docs/1.0/index.html');
    assert.match(guide,/href="\/project\/docs\/1.0\/">1.0 \(introduction\)/);
    assert.match(oldIntro,/href="\/project\/docs\/">2.0 \(latest\)/);
    assert.match(intro,/href="\/project\/docs\/guide\/setup\/#run"/);
    assert.match(intro,/href="\/project\/docs\/_assets\/file.txt"/);
    assert.match(oldIntro,/href="\/project\/docs\/1.0\/_assets\/file.txt"/);
    assert.match(oldIntro,/meta name="robots" content="noindex"/);
    assert.doesNotMatch(intro,/name="robots"/);
    assert.ok(oldIntro.includes('b'.repeat(40)+'/index.md'));
    assert.equal(await read('docs/_assets/file.txt'),'latest');
    assert.equal(await read('docs/1.0/_assets/file.txt'),'old');
    await assert.rejects(check({...config,collections:[latest,{...old,source:'docs/guide'}]},root),/must not overlap/);
    await assert.rejects(check({...config,collections:[latest,{...old,entry:'/DOCS/'}]},root),/entries must be distinct/);
    await assert.rejects(check({...config,collections:[latest,{...old,navigation:[{title:'x',pages:[{file:'index.md',title:'x',route:'/outside/'}]}]}]},root),/Entry route not found|outside collection/);
    const nav=[{title:'x',pages:[{file:'index.md',title:'x',route:'/docs/'},{file:'guide/setup.md',title:'y',route:'/docs/1.0/intruder/'}]}];
    await assert.rejects(check({...config,collections:[{...latest,navigation:nav},old]},root),/outside collection/);
    await symlink(path.join(root,'old'),path.join(root,'alias'));
    await assert.rejects(check({...config,collections:[latest,{...old,source:'alias'}]},root),/Symlink/);
});

test('historical missing links require pinned exact exceptions and stale exceptions fail',async t=>{
    const {root,set}=await fixture(t);
    const githubSource={repository:'owner/repo',commit:'a'.repeat(40)};
    const unavailableLinks=[{file:'index.md',href:'missing.md'}];
    await set('index.md','# Home\n\n[Old guide](missing.md)');
    await assert.rejects(check({},root),/Broken or unsafe URL/);
    await assert.rejects(check({unavailableLinks},root),/pinned githubSource/);
    const result=await build({githubSource,unavailableLinks},root);
    assert.equal(result.unavailableLinks[0].commit,githubSource.commit);
    const html=await readFile(path.join(root,'dist-docs/index.html'),'utf8');
    assert.match(html,/<span class="unavailable-link">Old guide \(not available in this version\)<\/span>/);
    await set('missing.md','# Now available');
    await assert.rejects(check({githubSource,unavailableLinks},root),/Unused unavailable link/);
    await assert.rejects(check({githubSource,unavailableLinks:[{file:'index.md',href:'javascript:alert(1)'}]},root),/relative link/);
});

test('theme customizes without changing safe text, route/base, defaults or output ownership',async t=>{
    const {root}=await fixture(t);
    await writeFile(path.join(root,'brand.css'),':root{--accent:#6b21a8}');
    await writeFile(path.join(root,'logo.png'),Buffer.from('synthetic logo'));
    const theme={brand:'Brand <script>',logo:'logo.png',css:'brand.css',links:[{text:'Guide <x>',href:'/guide/setup/'},{text:'Repo',href:'https://example.invalid/'}],announcement:'Notice <b>',footer:'Footer & team',toc:false,pager:false};
    const cfg={base:'/project/',theme};
    assert.equal((await check(cfg,root)).assets,2);assert.equal((await build(cfg,root)).assets,2);
    const out=path.join(root,'dist-docs'),html=await readFile(path.join(out,'index.html'),'utf8');
    assert.match(html,/Brand &lt;script&gt;/);assert.match(html,/Guide &lt;x&gt;/);
    assert.match(html,/href="\/project\/guide\/setup\/"/);assert.match(html,/Notice &lt;b&gt;/);
    assert.match(html,/Footer &amp; team/);assert.doesNotMatch(html,/aria-label="On this page"|aria-label="Page navigation"/);
    assert.match(html,/aria-label="Documentation"/);assert.match(html,/class="skip"/);
    const css=html.match(/href="\/project\/(_lume)\/(custom-[a-f0-9]+\.css)"/)[2];
    assert.equal(await readFile(path.join(out,'_lume',css),'utf8'),':root{--accent:#6b21a8}');
    for(const bad of [{css:'../brand.css'},{logo:'brand.css'},{links:[{text:'bad',href:'javascript:alert(1)'}]},{links:[{text:'bad',href:'/missing/'}]},{toc:'false'},{missing:true}]){
        await assert.rejects(check({theme:bad},root));await assert.rejects(build({theme:bad},root));
        assert.equal(await readFile(path.join(out,'index.html'),'utf8'),html);
    }
    await symlink(path.join(root,'brand.css'),path.join(root,'linked.css'));
    await assert.rejects(check({theme:{css:'linked.css'}},root),/Symlink/);
});

test('theme logo pairs select native dark artwork without changing legacy or default output',async t=>{
    const {root}=await fixture(t);
    const light='light raster',dark='dark raster';
    await writeFile(path.join(root,'light.png'),light);await writeFile(path.join(root,'dark.png'),dark);
    const html=()=>readFile(path.join(root,'dist-docs/index.html'),'utf8');
    for(const base of ['/','/project/']){
        const cfg={base,theme:{brand:'Brand & co',logo:{light:'light.png',dark:'dark.png'}}};
        assert.equal((await check(cfg,root)).assets,2);assert.equal((await build(cfg,root)).assets,2);
        const page=await html(),actual=page.match(/<picture><source media="\(prefers-color-scheme: dark\)" srcset="([^"]+)" \/><img class="brand-logo" src="([^"]+)" alt="" \/><\/picture> Brand &amp; co/);
        assert.ok(actual);assert.doesNotMatch(page,/<script/);
        for(const [url,bytes] of [[actual[1],dark],[actual[2],light]]){
            assert.ok(url.startsWith(base+'_lume/custom-'));
            assert.equal(await readFile(path.join(root,'dist-docs',url.slice(base.length)),'utf8'),bytes);
        }
        for(const logo of [{light:'light.png'},{dark:'dark.png'},{light:'light.png',dark:'dark.png',extra:true},{light:'light.png',dark:false},{light:'light.png',dark:'../dark.png'},{light:'light.png',dark:'https://example.invalid/dark.png'},{light:'light.png',dark:'logo.svg'},{light:'light.png',dark:'missing.png'},['light.png','dark.png'],null]){
            await assert.rejects(check({base,theme:{logo}},root));await assert.rejects(build({base,theme:{logo}},root));assert.equal(await html(),page);
        }
        await build({base,theme:{logo:'light.png'}},root);assert.doesNotMatch(await html(),/<picture>/);assert.match(await html(),/<img class="brand-logo"/);
        await build({base},root);assert.doesNotMatch(await html(),/brand-logo|<picture>/);
        assert.equal((await build({base,theme:{logo:{light:'light.png',dark:'light.png'}}},root)).assets,1);
    }
    await symlink(path.join(root,'dark.png'),path.join(root,'linked.png'));
    await assert.rejects(check({theme:{logo:{light:'light.png',dark:'linked.png'}}},root),/Symlink/);
    await mkdir(path.join(root,'older'));await writeFile(path.join(root,'older/index.md'),'# Older');
    const cfg={theme:{logo:{light:'light.png',dark:'dark.png'}},collections:[
        {label:'Latest',source:'docs',entry:'/docs/'},
        {label:'Older',source:'older',entry:'/older/',theme:{logo:false}}
    ]};
    assert.equal((await build(cfg,root)).assets,2);
    assert.match(await readFile(path.join(root,'dist-docs/docs/index.html'),'utf8'),/<picture>/);
    assert.doesNotMatch(await readFile(path.join(root,'dist-docs/older/index.html'),'utf8'),/brand-logo|<picture>/);
    cfg.collections[1].theme.logo='dark.png';
    assert.equal((await build(cfg,root)).assets,2);
    const older=await readFile(path.join(root,'dist-docs/older/index.html'),'utf8');
    assert.match(older,/<img class="brand-logo"/);assert.doesNotMatch(older,/<picture>/);
});

test('collection theme inherits defaults and layers CSS in the documented order',async t=>{
    const {root}=await fixture(t);
    await mkdir(path.join(root,'older'));await writeFile(path.join(root,'older/index.md'),'# Older');
    await writeFile(path.join(root,'base.css'),'body{color:purple}');await writeFile(path.join(root,'older.css'),'body{color:blue}');
    const cfg={theme:{brand:'Common',footer:'Shared',css:'base.css'},collections:[
        {label:'Latest',source:'docs',entry:'/docs/'},
        {label:'Older',source:'older',entry:'/older/',theme:{brand:'Older docs',footer:'',css:'older.css',toc:false}}
    ]};
    // Shared CSS appears in both collections, but is emitted only once.
    assert.equal((await check(cfg,root)).assets,2);
    assert.equal((await build(cfg,root)).assets,2);
    const read=f=>readFile(path.join(root,'dist-docs',f,'index.html'),'utf8');
    const latest=await read('docs'),older=await read('older');
    assert.match(latest,/>Common<\/a>/);assert.match(latest,/>Shared<\/footer>/);
    assert.match(older,/>Older docs<\/a>/);assert.doesNotMatch(older,/site-footer|On this page/);
    const styles=html=>[...html.matchAll(/href="\/_lume\/(custom-[a-f0-9]+\.css)"/g)].map(m=>m[1]);
    assert.equal(styles(latest).length,1);assert.equal(styles(older).length,2);assert.equal(styles(older)[0],styles(latest)[0]);
    assert.equal(await readFile(path.join(root,'dist-docs/_lume',styles(older)[1]),'utf8'),'body{color:blue}');
});

test('watched preview builds initially, updates safely, keeps last good output and applies repaired edits',async t=>{
    const {root,set}=await fixture(t);
    const conf=path.join(root,'lume.config.mjs');
    await writeFile(conf,"export default {base:'/project/',search:true,theme:{css:'theme.css'},downloads:['sample.py']}");
    await writeFile(path.join(root,'sample.py'),'print(1)');
    await writeFile(path.join(root,'theme.css'),'body{color:green}');
    const cli=fileURLToPath(new URL('../src/cli.js',import.meta.url));
    const child=spawn(process.execPath,[cli,'preview','--watch','4198'],{cwd:root,stdio:['ignore','pipe','pipe']});
    t.after(()=>child.kill());
    let logs=''; child.stdout.on('data',d=>logs+=d);child.stderr.on('data',d=>logs+=d);
    async function until(predicate){
        const end=Date.now()+12000;
        while(Date.now()<end){if(await predicate())return;await new Promise(r=>setTimeout(r,100));}
        assert.fail('Timed out: '+logs);
    }
    await until(()=>logs.includes('Preview: http://127.0.0.1:4198/project/'));
    const page=async()=>{const r=await fetch('http://127.0.0.1:4198/project/');assert.equal(r.status,200);return r.text();};
    const initial=await page();assert.match(initial,/Home &amp; hello/);
    const prod=await readFile(path.join(root,'dist-docs/index.html'),'utf8');assert.equal(withoutRefresh(initial),prod);assert.match(initial,/<script data-lume-preview-refresh>/);
    const lock=path.join(root,'.lume-build-lock');
    await mkdir(lock);
    await set('index.md','# Updated\n\n[Guide](guide/setup.md)');
    await until(()=>logs.includes('Preview rebuild waiting'));
    assert.equal(await page(),initial);
    await rm(lock,{recursive:true});
    // The lock goes away without another content edit. The pending snapshot must rebuild.
    await until(()=>logs.match(/Preview rebuilt/g)?.length===2);
    assert.match(await page(),/Updated/);
    const searchHttp=async()=>{const r=await fetch('http://127.0.0.1:4198/project/_search/');assert.equal(r.status,200);return r.text();};
    assert.match(await searchHttp(),/Updated/);
    const good=await page();
    await set('index.md','# Invalid\n\n[Missing](missing.md)');
    await until(()=>logs.includes('Preview rebuild failed'));
    assert.equal(await page(),good);
    assert.doesNotMatch(await searchHttp(),/>Invalid<\/a>/);
    await new Promise(r=>setTimeout(r,1200));
    assert.equal(logs.match(/Preview rebuild failed/g)?.length,1);
    await set('index.md','# Repaired');
    await until(()=>logs.match(/Preview rebuilt/g)?.length===3);
    assert.match(await page(),/Repaired/);
    assert.match(await searchHttp(),/Repaired/);
    assert.doesNotMatch(await searchHttp(),/>Updated<\/a>/);
    await writeFile(path.join(root,'theme.css'),'body{color:blue}');
    await until(()=>logs.match(/Preview rebuilt/g)?.length===4);
    const updated=await page();assert.notEqual(updated,good);
    const css=updated.match(/href="([^"]+custom-[^"]+\.css)"/)[1];
    assert.equal(await (await fetch('http://127.0.0.1:4198'+css)).text(),'body{color:blue}');
    await writeFile(path.join(root,'sample.py'),'print(2)');
    await until(()=>logs.match(/Preview rebuilt/g)?.length===5);
    const download=await fetch('http://127.0.0.1:4198/project/_downloads/sample.py/source.txt');
    assert.equal(download.headers.get('content-type'),'text/plain');assert.equal(download.headers.get('x-content-type-options'),'nosniff');
    assert.equal(await download.text(),'print(2)');
    await rm(path.join(root,'sample.py'));
    await until(()=>logs.match(/Preview rebuild failed/g)?.length===2);
    assert.equal(await (await fetch('http://127.0.0.1:4198/project/_downloads/sample.py/source.txt')).text(),'print(2)');
    await writeFile(path.join(root,'sample.py'),'print(3)');
    await until(()=>logs.match(/Preview rebuilt/g)?.length===6);
    assert.equal(await (await fetch('http://127.0.0.1:4198/project/_downloads/sample.py/source.txt')).text(),'print(3)');

    const status=await new Promise((resolve,reject)=>get('http://127.0.0.1:4198/project/',{headers:{Host:'untrusted.example.invalid'}},r=>{r.resume();resolve(r.statusCode);}).on('error',reject));
    assert.equal(status,404);
    await writeFile(conf,"export default {base:'/other/'}");
    await until(()=>logs.includes('Configuration changed'));
    assert.match(await page(),/Repaired/);
    assert.equal((await fetch('http://127.0.0.1:4198/other/')).status,404);
});

test('cross-site authoring samples reveal supported subset and explicit unsupported formats',async t=>{
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-formats-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    for(const base of ['/','/sample/']){
        const source=path.join(root,'docs');await mkdir(source,{recursive:true});
        const put=(name,data)=>writeFile(path.join(source,name),data);
        // Original, minimal analogues of documented source conventions.
        await put('index.md','# Handbook\n\n[Guide](guide.md#topic)\n\n| Name | State |\n| --- | --- |\n| Test | Ready |');
        await put('guide.md','# Guide\n\n## Topic\n\n> [!NOTE]\n> Note text\n\n:::tip\nTip text\n:::\n\n```js\nconsole.log(1);\n```');
        const cfg={base,navigation:[{title:'Guide',pages:[{file:'index.md',route:'/',title:'Handbook'},{file:'guide.md',route:'/guide/',title:'Guide'}]}]};
        assert.equal((await build(cfg,root)).pages,2);
        const home=await readFile(path.join(root,'dist-docs/index.html'),'utf8');
        const guide=await readFile(path.join(root,'dist-docs/guide/index.html'),'utf8');
        assert.match(home,/<table/);assert.ok(home.includes(base+'guide/#user-content-topic'));
        assert.match(guide,/\[!NOTE\]/);assert.match(guide,/:::tip/); // unconverted framework directives
        for(const filename of ['component.mdx','page.mdoc','page.adoc','page.rst','page.html','openapi.json']){
            await put(filename,'fixture');
            await assert.rejects(check(cfg,root),/Unsupported content file/);
            await rm(path.join(source,filename));
        }
        await put('guide.md','---\ntitle: Metadata guide\n---\n\n## Topic');
        await build(cfg,root);
        const meta=await readFile(path.join(root,'dist-docs/guide/index.html'),'utf8');
        assert.match(meta,/title: Metadata guide/); // not interpreted as metadata
    }
});

test('watch snapshot rejects symlinked source and theme ancestors without inspecting outside descendants',async t=>{
    const dir=await mkdtemp(path.join(os.tmpdir(),'lume-watch-ancestor-'));
    t.after(()=>rm(dir,{recursive:true,force:true}));
    const root=path.join(dir,'project'), outside=path.join(dir,'outside');
    const ancestor=path.join(root,'nested');
    await mkdir(path.join(ancestor,'docs'),{recursive:true});
    await mkdir(path.join(ancestor,'styles'),{recursive:true});
    await writeFile(path.join(ancestor,'docs/index.md'),'# Safe local');
    await writeFile(path.join(ancestor,'styles/theme.css'),'body{color:green}');
    const source=path.join(ancestor,'docs'), css=path.join(ancestor,'styles/theme.css');
    const cfg={source:'nested/docs',theme:{css:'nested/styles/theme.css'}};
    await build(cfg,root);
    const good=await readFile(path.join(root,'dist-docs/index.html'),'utf8');
    await writeFile(path.join(root,'lume.config.mjs'),'export default '+JSON.stringify(cfg));
    const cli=fileURLToPath(new URL('../src/cli.js',import.meta.url));
    const child=spawn(process.execPath,[cli,'preview','--watch','4199'],{cwd:root,stdio:['ignore','pipe','pipe']});
    t.after(()=>child.kill());
    let logs='';child.stdout.on('data',d=>logs+=d);child.stderr.on('data',d=>logs+=d);
    async function until(p){
        const end=Date.now()+12000;
        while(Date.now()<end){if(p())return;await new Promise(r=>setTimeout(r,100));}
        assert.fail('Timed out: '+logs);
    }
    await until(()=>logs.includes('Preview: http://127.0.0.1:4199/'));
    const page=async()=>(await fetch('http://127.0.0.1:4199/')).text();
    assert.equal(withoutRefresh(await page()),good);
    const initial=await fingerprintPath(root,source,true);
    await mkdir(path.join(outside,'docs'),{recursive:true});
    await mkdir(path.join(outside,'styles'),{recursive:true});
    const sentinel=path.join(outside,'docs','SYNTHETIC-OUTSIDE-SENTINEL.md');
    await writeFile(sentinel,'# not part of this project');
    await writeFile(path.join(outside,'styles/theme.css'),'body{color:red}');
    await rename(ancestor,path.join(root,'saved'));
    await symlink(outside,ancestor,'dir');
    const blocked=await fingerprintPath(root,source,true);
    const blockedTheme=await fingerprintPath(root,css);
    assert.notDeepEqual(blocked,initial);
    assert.deepEqual(blocked,blockedTheme); // stopped at the same first blocked ancestor
    await until(()=>logs.includes('Preview rebuild failed'));
    assert.equal(withoutRefresh(await page()),good);
    assert.doesNotMatch(JSON.stringify(blocked),/SYNTHETIC-OUTSIDE-SENTINEL|outside/);
    await writeFile(sentinel,'# outside changed');
    await writeFile(path.join(outside,'styles/theme.css'),'body{color:orange}');
    assert.deepEqual(await fingerprintPath(root,source,true),blocked);
    assert.deepEqual(await fingerprintPath(root,css),blockedTheme);
    await assert.rejects(build(cfg,root),/Symlink/);
    assert.equal(await readFile(path.join(root,'dist-docs/index.html'),'utf8'),good);
    await new Promise(r=>setTimeout(r,1200));
    assert.equal(logs.match(/Preview rebuild failed/g)?.length,1);
    assert.equal(withoutRefresh(await page()),good);
    await rm(ancestor);await rename(path.join(root,'saved'),ancestor);
    assert.notDeepEqual(await fingerprintPath(root,source,true),blocked);
    await writeFile(path.join(source,'index.md'),'# Local restored');
    await until(()=>logs.match(/Preview rebuilt/g)?.length===2);
    assert.match(await page(),/Local restored/);
});

test('opt-in frontmatter supplies escaped page title and description without changing defaults',async t=>{
    const {root,set}=await fixture(t);
    await set('index.md','---\ntitle: "Brand <script>"\ndescription: \'A "quoted" <desc>\'\nsidebar: { order: 1 }\n---\n\n# Different heading\n\n[Read](guide/setup.md#run)');
    await set('guide/setup.md','---\ndescription: >-\n  Guide description\n  continued\n---\n\n# Setup\n\n## Run');
    const cfg={frontmatter:true,base:'/site/'};
    await build(cfg,root);
    const home=await readFile(path.join(root,'dist-docs/index.html'),'utf8');
    const guide=await readFile(path.join(root,'dist-docs/guide/setup/index.html'),'utf8');
    assert.match(home,/<h1>Brand &lt;script&gt;<\/h1>/);
    assert.match(home,/<h2 id="user-content-different-heading">Different heading<\/h2>/);
    assert.match(home,/name="description" content="A &quot;quoted&quot; &lt;desc&gt;"/);
    assert.match(home,/href="\/site\/guide\/setup\/#user-content-run"/);
    assert.doesNotMatch(home,/sidebar:|<script>/);
    assert.match(guide,/<h1>Setup<\/h1>/);
    assert.match(guide,/name="description" content="Guide description continued"/);
    const manifest=JSON.parse(await readFile(path.join(root,'dist-docs/manifest.json'),'utf8'));
    assert.equal(manifest[0].title,'Brand <script>');assert.equal(manifest[0].description,'A "quoted" <desc>');
    for(const bad of ['title: [x]','title: x\ntitle: y','title: &a x\ndescription: *a','title: !foo x','draft: true','draft: "false"']){
        await set('index.md','---\n'+bad+'\n---\n\n# Body');
        await assert.rejects(check(cfg,root),/Invalid frontmatter/);
    }
    await set('index.md','---\ntitle: '+'界'.repeat(5500)+'\n---\n\n# Body');
    await assert.rejects(check(cfg,root),/metadata exceeds 16 KiB/);
    await set('index.md','---\ntitle: '+'界'.repeat(5400)+'\n---\n\n# Body');
    assert.equal((await check(cfg,root)).pages,2);
    await set('index.md','---\n# ordinary rule\n\nParagraph');
    await assert.rejects(check(cfg,root),/missing closing/);
    await build({},root);
    assert.match(await readFile(path.join(root,'dist-docs/index.html'),'utf8'),/ordinary rule/);
});

test('frontmatter with trailing delimiter whitespace still blocks drafts before replacement',async t=>{
    const {root,set}=await fixture(t),cfg={frontmatter:true,search:true};
    await set('index.md','--- \ntitle: Published\ndraft: false\n--- \n\n# Published');
    await build(cfg,root);
    const read=file=>readFile(path.join(root,'dist-docs',file),'utf8');
    const files=['index.html','manifest.json','_search/index.html'];
    const previous=await Promise.all(files.map(read));
    assert.doesNotMatch(previous[0],/draft: false/);
    for(const open of ['---  \n','\uFEFF---\t\r\n']){
        await set('index.md',open+'draft: true\r\n---\r\n\r\n# Unpublished');
        await assert.rejects(check(cfg,root),/draft content/);
        await assert.rejects(build(cfg,root),/draft content/);
        assert.deepEqual(await Promise.all(files.map(read)),previous);
    }
    await build({},root);
    assert.match(await read('index.html'),/draft: true/);
});

test('nested navigation preserves depth-first reading order and expands active ancestors',async t=>{
    const {root}=await fixture(t);
    const navigation=[{title:'Guide <x>',pages:[{file:'index.md'}, {title:'Section',pages:[{title:'Deep',pages:[{file:'guide/setup.md',title:'Setup override'}]}]}]}];
    const cfg={navigation,base:'/project/'};
    await build(cfg,root);
    const html=await readFile(path.join(root,'dist-docs/guide/setup/index.html'),'utf8');
    assert.match(html,/<details open><summary>Guide &lt;x&gt;<\/summary>/);
    assert.match(html,/<details open><summary>Section<\/summary>/);
    assert.match(html,/<details open><summary>Deep<\/summary>/);
    assert.match(html,/href="\/project\/guide\/setup\/" aria-current="page">Setup override/);
    const start=await readFile(path.join(root,'dist-docs/index.html'),'utf8');
    assert.match(start,/<details><summary>Section<\/summary>/);
    assert.match(start,/Setup override →/);
    navigation[0].pages[1].open=true;
    await build(cfg,root);
    assert.match(await readFile(path.join(root,'dist-docs/index.html'),'utf8'),/<details open><summary>Section<\/summary>/);
    await assert.rejects(check({navigation:[{title:'Sparse',pages:Array(1)}]},root),/Invalid/);
    const cycle={title:'Cycle',pages:[]};cycle.pages.push(cycle);
    await assert.rejects(check({navigation:[cycle]},root),/Cyclic/);
    let deep={file:'index.md'};for(let n=0;n<9;n++)deep={title:'Depth',pages:[deep]};
    await assert.rejects(check({navigation:[deep]},root),/eight levels/);
    await assert.rejects(check({navigation:[{title:'Dup',pages:[{file:'index.md'},{title:'Nested',pages:[{file:'index.md'}]}]}]},root),/duplicate/);
});

test('local search is opt-in, scoped, escaped, and preserves static heading destinations',async t=>{
    const {root,set}=await fixture(t);
    const read=f=>readFile(path.join(root,'dist-docs',f),'utf8');
    await build({},root);
    await assert.rejects(read('_search/index.html'),/ENOENT/);
    await set('guide/setup.md','# Setup\n\n## Run & \<script>\n\n## Run & \<script>');
    // Remove the old heading link; use the actual generated IDs to check results.
    await set('index.md','# Home\n\n[Guide](guide/setup.md)');
    await mkdir(path.join(root,'old'));await writeFile(path.join(root,'old/index.md'),'# Old only\n\n## Legacy');
    const cfg={base:'/project/',search:true,entry:'/current/',collections:[
        {label:'Current',source:'docs',entry:'/current/'},{label:'Old',source:'old',entry:'/old/'}]};
    await build(cfg,root);
    const current=await read('current/_search/index.html'),old=await read('old/_search/index.html');
    assert.match(current,/Search Current/);assert.doesNotMatch(current,/Old only/);
    assert.match(old,/Legacy/);assert.doesNotMatch(old,/Setup/);
    assert.match(current,/Content-Security-Policy/);assert.match(current,/src="\/project\/_lume\/search.js"/);
    const manifest=JSON.parse(await read('manifest.json'));
    const guide=manifest.find(p=>p.route==='/current/guide/setup/');
    for(const h of guide.headings)assert.ok(current.includes('/project/current/guide/setup/#'+encodeURIComponent(h.id)));
    assert.doesNotMatch(current,/<script>.*<\/script>/);
    const page=await read('current/index.html');
    assert.match(page,/href="\/project\/current\/_search\/"/);assert.doesNotMatch(page,/<script/);
    await build({...cfg,collections:[cfg.collections[0],{...cfg.collections[1],search:false}]},root);
    await assert.rejects(read('old/_search/index.html'),/ENOENT/);
    await set('_search.md','# Collision');await assert.rejects(check(cfg,root),/Output collision/);
    await assert.rejects(check({search:'yes'},root),/search must be/);
});

test('opt-in landing pages preserve navigation, metadata and safe links at both mounts',async t=>{
    const {root,set}=await fixture(t);
    await set('index.md',`---
layout: home
title: Welcome & <team>
description: Start safely
hero:
  tagline: Choose your next step <script>
  actions:
    - text: Read setup
      link: guide/setup.md#run
    - text: Repository
      link: https://github.com/example/project
features:
  - title: Setup <now>
    details: Plain text & more
    link: /guide/setup/
  - title: Plain card
---

## Learn more

[Setup](guide/setup.md)
`);
    for(const base of ['/','/project/']){
        const cfg={base,frontmatter:true,search:true,theme:{toc:false}};
        assert.equal((await check(cfg,root)).pages,2);
        await build(cfg,root);
        const home=await readFile(path.join(root,'dist-docs/index.html'),'utf8');
        assert.match(home,/class="layout home-layout no-toc"/);
        assert.match(home,/class="home-page"/);
        assert.match(home,/Welcome &amp; &lt;team&gt;/);
        assert.match(home,/class="home-actions"/);
        assert.ok(home.includes('href="'+base+'guide/setup/#user-content-run"'));
        assert.ok(home.includes('href="'+base+'guide/setup/"'));
        assert.match(home,/Choose your next step &#x3C;script>/);
        assert.match(home,/Browse documentation/);
        assert.match(home,/aria-current="page"/);
        assert.match(home,/class="search-link"/);
        assert.doesNotMatch(home,/<script>|aria-label="Page navigation"/);
        const guide=await readFile(path.join(root,'dist-docs/guide/setup/index.html'),'utf8');
        assert.doesNotMatch(guide,/home-layout/);
        assert.match(guide,/aria-label="Page navigation"/);
    }
    const good=await readFile(path.join(root,'dist-docs/index.html'),'utf8');
    for(const link of ['javascript:alert(1)','//example.invalid','https:evil.test','missing.md','guide/setup.md#nope']){
        await set('index.md','---\nlayout: home\ntitle: Home\nhero:\n  actions:\n    - text: Bad\n      link: "'+link+'"\n---\n');
        await assert.rejects(build({frontmatter:true},root),/Broken or unsafe URL/);
        assert.equal(await readFile(path.join(root,'dist-docs/index.html'),'utf8'),good);
    }
    await set('index.md','---\nlayout: home\ntitle: Home\nfeatures: true\n---\n');
    await assert.rejects(check({frontmatter:true},root),/Invalid frontmatter/);
    await build({},root);assert.doesNotMatch(await readFile(path.join(root,'dist-docs/index.html'),'utf8'),/home-layout/);
});

test('explicit downloads are byte-identical inert text with original filenames and no default exposure',async t=>{
    const {root,set}=await fixture(t);
    await mkdir(path.join(root,'examples'));
    const source=path.join(root,'examples','demo.html');
    const bytes=Buffer.from('<script>document.body.textContent="ran"</script>\r\n');
    await writeFile(source,bytes);
    await set('index.md','# Home\n\n[Demo](/_downloads/examples/demo.html/source.txt)');
    await assert.rejects(check({},root),/Broken or unsafe URL/);
    for(const base of ['/','/manual/']){
        const cfg={base,downloads:['examples/demo.html'],search:true};
        assert.equal((await check(cfg,root)).assets,1);
        await build(cfg,root);
        const read=f=>readFile(path.join(root,'dist-docs',f));
        assert.deepEqual(await read('_downloads/examples/demo.html/source.txt'),bytes);
        const home=(await read('index.html')).toString();
        assert.ok(home.includes('href="'+base+'_downloads/examples/demo.html/source.txt" download="demo.html"'));
        assert.doesNotMatch(home,/<script>|<iframe/);
        assert.equal(JSON.parse(await read('manifest.json')).length,2);
        assert.doesNotMatch((await read('_search/index.html')).toString(),/source.txt/);
        assert.ok((await stat(path.join(root,'dist-docs/_downloads/examples/demo.html'))).isDirectory());
    }
    const cfg={downloads:['examples/demo.html']};
    const before=await readFile(path.join(root,'dist-docs/_downloads/examples/demo.html/source.txt'));
    for(const invalid of [['../demo.html'],['examples'],['examples/demo.html','examples/demo.html'],['docs/index.md'],['dist-docs/index.html']])
        await assert.rejects(build({downloads:invalid},root));
    const link=path.join(root,'examples','bad.txt');await symlink(source,link);
    await assert.rejects(check({downloads:['examples/bad.txt']},root),/Symlink/);
    await writeFile(source,Buffer.from([0xff]));await assert.rejects(build(cfg,root),/UTF-8/);
    await writeFile(source,Buffer.alloc(2*1024*1024+1,65));await assert.rejects(build(cfg,root),/2 MiB/);
    assert.deepEqual(await readFile(path.join(root,'dist-docs/_downloads/examples/demo.html/source.txt')),before);
});

test('downloads respect collection scopes, route collisions and opt-in landing links',async t=>{
    const {root,set}=await fixture(t);
    await mkdir(path.join(root,'another'));await mkdir(path.join(root,'samples'));
    await writeFile(path.join(root,'samples','hello.py'),'print("hello")\n');
    await set('index.md','---\nlayout: home\ntitle: Manual\nhero:\n  actions:\n    - text: Download Python\n      link: /_downloads/samples/hello.py/source.txt\n---\n\n[Current guide](guide/setup.md)');
    await writeFile(path.join(root,'another','index.md'),'# Next\n\n[Python](/next/_downloads/samples/hello.py/source.txt)');
    const cfg={base:'/pkg/',frontmatter:true,search:true,collections:[
        {label:'Stable',source:'docs',entry:'/',downloads:['samples/hello.py']},
        {label:'Next',source:'another',entry:'/next/',downloads:['samples/hello.py']}
    ]};
    await build(cfg,root);
    const read=f=>readFile(path.join(root,'dist-docs',f),'utf8');
    assert.match(await read('index.html'),/href="\/pkg\/_downloads\/samples\/hello.py\/source.txt" download="hello.py"/);
    assert.match(await read('next/index.html'),/href="\/pkg\/next\/_downloads\/samples\/hello.py\/source.txt" download="hello.py"/);
    assert.equal(await read('_downloads/samples/hello.py/source.txt'),await read('next/_downloads/samples/hello.py/source.txt'));
    await writeFile(path.join(root,'another','index.md'),'# Next\n\n[Wrong version](/_downloads/samples/hello.py/source.txt)');
    await assert.rejects(check(cfg,root),/Broken or unsafe URL/);
    await set('index.md','# Home');
    await mkdir(path.join(root,'docs','_downloads','samples','hello.py'),{recursive:true});
    await writeFile(path.join(root,'docs','_downloads','samples','hello.py','source.txt'),'collision');
    await assert.rejects(check({downloads:['samples/hello.py']},root),/collision/);
    await assert.rejects(check(cfg,root),/Asset link collision/);
});

test('all collection source roots are excluded before any source download is read',async t=>{
    const {root,set}=await fixture(t);
    await set('index.md','# Stable');
    await mkdir(path.join(root,'next','nested'),{recursive:true});
    await writeFile(path.join(root,'next','nested','index.md'),'# Next');
    await writeFile(path.join(root,'next','nested','example.txt'),'inside next');
    await writeFile(path.join(root,'docs','guide','source.txt'),'inside stable');
    await mkdir(path.join(root,'docs-examples'));
    await writeFile(path.join(root,'docs-examples','shared.py'),'print("shared")');
    const stable={label:'Stable',source:'docs',entry:'/',downloads:['docs-examples/shared.py']};
    const next={label:'Next',source:'next/nested',entry:'/next/',downloads:['docs-examples/shared.py']};
    const cfg={collections:[stable,next]};
    await build(cfg,root);
    const read=f=>readFile(path.join(root,'dist-docs',f),'utf8');
    assert.equal(await read('_downloads/docs-examples/shared.py/source.txt'),'print("shared")');
    assert.equal(await read('next/_downloads/docs-examples/shared.py/source.txt'),'print("shared")');
    for(const [source,target] of [[stable,'next/nested/example.txt'],[next,'docs/guide/source.txt']]){
        const bad={...source,downloads:[target]};
        const collections=cfg.collections.map(item=>item===source?bad:item);
        await assert.rejects(check({collections},root),/outside output and docs source/);
        await assert.rejects(check({collections:[...collections].reverse()},root),/outside output and docs source/);
    }
    await symlink(path.join(root,'next'),path.join(root,'alias'));
    await assert.rejects(check({collections:[stable,{...next,source:'alias/nested'}]},root),/Symlink/);
    await assert.rejects(check({collections:[{...stable,downloads:['alias/nested/example.txt']},next]},root),/Symlink/);
    await assert.rejects(check({collections:[stable,{...next,source:'docs/guide'}]},root),/must not overlap/);
});

test('opt-in sitemap uses canonical routes, excludes non-pages and old noindex versions',async t=>{
    const {root}=await fixture(t);
    await mkdir(path.join(root,'old'));await writeFile(path.join(root,'old','index.md'),'# Older version');
    await mkdir(path.join(root,'examples'));await writeFile(path.join(root,'examples','script.js'),'console.log(1);');
    await writeFile(path.join(root,'docs','asset.txt'),'Public text');
    const collections=[{label:'Current',source:'docs',entry:'/',downloads:['examples/script.js']},
        {label:'Old',source:'old',entry:'/old/',noindex:true}];
    const read=f=>readFile(path.join(root,'dist-docs',f),'utf8');
    for(const base of ['/','/project/']){
        const siteUrl='https://example.invalid'+base;
        const cfg={base,siteUrl,collections,search:true,sitemap:true,redirects:{'/setup-old/':'/guide/setup/#user-content-run','/retired/':'/old/'}};
        assert.equal((await check(cfg,root)).pages,3);
        await build(cfg,root);
        const xml=await read('sitemap.xml');
        assert.equal(xml,'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
            '  <url><loc>'+siteUrl+'</loc></url>\n  <url><loc>'+siteUrl+'guide/setup/</loc></url>\n</urlset>\n');
        const canonical=url=>'<link rel="canonical" href="'+url+'"';
        for(const [file,suffix] of [['index.html',''],['guide/setup/index.html','guide/setup/'],['old/index.html','old/'],['setup-old/index.html','guide/setup/'],['retired/index.html','old/']]){
            const html=await read(file);
            assert.ok(html.includes(canonical(siteUrl+suffix)),file);
            assert.equal(html.includes('name="robots" content="noindex"'),['old/index.html','setup-old/index.html','retired/index.html'].includes(file));
        }
        assert.ok((await read('setup-old/index.html')).includes('url='+base+'guide/setup/#user-content-run'));
        await build(cfg,root);assert.equal(await read('sitemap.xml'),xml);
        await build({...cfg,sitemap:false},root);
        await assert.rejects(read('sitemap.xml'),{code:'ENOENT'});
        assert.ok((await read('setup-old/index.html')).includes(canonical(siteUrl+'guide/setup/')));
        await build({...cfg,sitemap:false,siteUrl:undefined},root);
        assert.ok((await read('setup-old/index.html')).includes(canonical(base+'guide/setup/')));
        assert.doesNotMatch(await read('index.html'),/rel="canonical"/);
    }
});

test('sitemap validation rejects collisions, malformed site URLs, and no indexable pages before replacing output',async t=>{
    const {root}=await fixture(t);
    const out=path.join(root,'dist-docs'), read=()=>readFile(path.join(out,'index.html'));
    const cfg={base:'/pkg/',siteUrl:'https://example.invalid/pkg/',sitemap:true};
    await build(cfg,root);const before=await read(), xml=await readFile(path.join(out,'sitemap.xml'));
    for(const siteUrl of [undefined,'https:example.invalid/pkg/','https:///example.invalid/pkg/','ftp://example.invalid/pkg/','http://u:p@example.invalid/pkg/','https://@example.invalid/pkg/','https://example.invalid/pkg/?','https://example.invalid/pkg/#','https://example.invalid/other/','https://example.invalid/pkg','https://example.invalid/./pkg/','https://example.invalid/%2e/pkg/','https://example.invalid\\pkg/','https://example.invalid/pkg/\n']){
        await assert.rejects(check({...cfg,siteUrl},root),/siteUrl/);
        await assert.rejects(build({...cfg,siteUrl},root),/siteUrl/);
        assert.deepEqual(await read(),before);assert.deepEqual(await readFile(path.join(out,'sitemap.xml')),xml);
    }
    await assert.rejects(check({...cfg,sitemap:'true'},root),/sitemap must be true or false/);
    await mkdir(path.join(root,'docs','sitemap.xml'));
    await writeFile(path.join(root,'docs','sitemap.xml','index.md'),'# Collision');
    await assert.rejects(check(cfg,root),/Output collision/);
    await assert.rejects(build(cfg,root),/Output collision/);
    assert.deepEqual(await read(),before);
    await build({...cfg,sitemap:false},root);
    assert.ok((await stat(path.join(out,'sitemap.xml'))).isDirectory());
    await rm(path.join(root,'docs','sitemap.xml'),{recursive:true});
    await mkdir(path.join(root,'other'));await writeFile(path.join(root,'other','index.md'),'# Other');
    const collections=[{label:'One',source:'docs',entry:'/',noindex:true},{label:'Two',source:'other',entry:'/old/',noindex:true}];
    await assert.rejects(check({...cfg,collections},root),/at least one indexable/);
    await assert.rejects(check({...cfg,collections:[{...collections[0],sitemap:true},collections[1]]},root),/site config/);
    await build({...cfg,collections,sitemap:false},root);
    assert.match(await readFile(path.join(out,'index.html'),'utf8'),/name="robots" content="noindex"/);
    await assert.rejects(readFile(path.join(out,'sitemap.xml')),{code:'ENOENT'});
});

test('sitemap bounds and XML entities are checked without a huge filesystem fixture',async()=>{
    const {renderSitemap}=await import('../src/discovery.js');
    const c={base:'/',siteUrl:'https://example.invalid/'};
    const group=(pages)=>[{c:{},pages}];
    const short={route:'/'};
    assert.throws(()=>renderSitemap(c,group(Array(50001).fill(short))),/50,000/);
    const tooLong={route:'/'+ 'a'.repeat(2048)+'/'};
    assert.throws(()=>renderSitemap(c,group([tooLong])),/2,048/);
    const wide={route:'/'+ 'a'.repeat(1050)+'/'};
    assert.throws(()=>renderSitemap(c,group(Array(50000).fill(wide))),/50 MiB/);
    assert.match(renderSitemap({...c,siteUrl:'https://a&b.invalid/'},group([short])),/<loc>https:\/\/a&amp;b\.invalid\/<\/loc>/);
});

test('preview serves sitemap XML from the generated base using GET and HEAD',async t=>{
    const {root}=await fixture(t);
    const base='/pkg/', siteUrl='https://example.invalid'+base;
    const cfg={base,siteUrl,sitemap:true};
    await writeFile(path.join(root,'lume.config.mjs'),'export default '+JSON.stringify(cfg));
    await build(cfg,root);
    const cli=fileURLToPath(new URL('../src/cli.js',import.meta.url));
    const child=spawn(process.execPath,[cli,'preview','4211'],{cwd:root,stdio:['ignore','pipe','pipe']});
    t.after(()=>child.kill());
    await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('exit',reject);});
    const endpoint='http://127.0.0.1:4211/pkg/sitemap.xml';
    const res=await fetch(endpoint);assert.equal(res.status,200);assert.match(res.headers.get('content-type'),/^application\/xml/);
    assert.equal(await res.text(),await readFile(path.join(root,'dist-docs','sitemap.xml'),'utf8'));
    const head=await fetch(endpoint,{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');
    assert.equal((await fetch('http://127.0.0.1:4211/sitemap.xml')).status,404);
});


test('sitemap follows page removal and does not leave stale generated URLs',async t=>{
    const {root,set}=await fixture(t);
    const cfg={siteUrl:'https://example.invalid/',sitemap:true};
    const read=f=>readFile(path.join(root,'dist-docs',f),'utf8');
    await build(cfg,root);assert.match(await read('sitemap.xml'),/guide\/setup\//);
    await set('index.md','# Home');await rm(path.join(root,'docs','guide','setup.md'));
    await build(cfg,root);
    assert.doesNotMatch(await read('sitemap.xml'),/guide\/setup\//);
    await assert.rejects(read('guide/setup/index.html'),{code:'ENOENT'});
    await build({siteUrl:cfg.siteUrl},root);
    await assert.rejects(read('sitemap.xml'),{code:'ENOENT'});
    assert.match(await read('index.html'),/rel="canonical" href="https:\/\/example.invalid\/"/);
});


test('legacy SPA selects only known page and redirect routes and preserves heading fragments',()=>{
    for(const base of ['/','/project/']){
        const at=route=>base.slice(0,-1)+route;
        const pages=[['/',base],['/docs/',at('/docs/')],['/docs/new/',at('/docs/new/')],['/docs/old/actual/',at('/docs/old/actual/')]];
        const aliases=[['/docs/old/',at('/docs/new/')],['/compare/',at('/docs/new/#fixed')]];
        const resolve=(pathname=base,hash='',search='')=>legacyDestination({pathname,search,hash},base,pages,aliases);
        for(const [pathname,hash,search,target] of [
            [base,'#/docs/old#run','',at('/docs/new/#run')],
            [base,'#/docs/old/?x=1#%C3%A9','',at('/docs/new/#%C3%A9')],
            [base,'#run','?_r=%2Fdocs%2Fold',at('/docs/new/#run')],
            [base,'','#no',null],
            [base,'','?_r=docs%2Fold%23run',at('/docs/new/#run')],
            [base,'#/compare#ignored','?_r=/docs/old',at('/docs/new/#fixed')],
            [at('/docs/old/removed/'),'#run','',at('/docs/new/#run')],
            [base,'#/docs/old/actual#run','',at('/docs/old/actual/#run')],
            [base,'#/docs/old/extra#run','',at('/docs/new/#run')],
            [at('/404.html'),'#/docs/new','',at('/docs/new/')],
            [base,'#/docs','',at('/docs/')],
            [base,'#/docs/%6eew#run','',at('/docs/new/#run')],
            [base,'#/','',base],
            [base,'#normal-heading','',null],
            [base,'#/unknown','',null],
            [base,'#/examples','',null],
            [base,'#/docs/unknown/extra','',null],
            [base,'#/docs//old','',null],
            [base,'#//evil.invalid/x','',null],
            [base,'#/docs/%2Fold','',null],
            [base,'#/docs/%5Cold','',null],
            [base,'#/docs/%2e%2e/old','',null],
            [base,'#/docs/%ZZ','',null],
            [base,'#/docs/old#%00','',null],
            [base,'#/docs/old#%ZZ','',null],
            [base,'','?_r=https://evil.invalid',null],
            [base,'','?_r=//evil.invalid',null],
            [base,'','?_r=/docs/old&_r=/docs/new',null],
            [base,'#/docs/old#'+'x'.repeat(4100),'',null],
        ])assert.equal(resolve(pathname,hash,search),target,JSON.stringify([pathname,hash,search]));
        if(base!=='/')assert.equal(resolve('/other/','#/docs/old',''),null);
    }
});

test('legacy SPA is opt-in, generates only root and 404 entry points and leaves the graph unchanged',async t=>{
    const {root}=await fixture(t);
    const navigation=[{title:'Guides',pages:[{file:'index.md',route:'/docs/'},{file:'guide/setup.md',route:'/docs/install/'}]}];
    const cfg={entry:'/docs/',base:'/project/',siteUrl:'https://example.invalid/project/',sitemap:true,headingIds:'github',navigation,redirects:{'/docs/old/':'/docs/install/','/compare/':'/docs/install/#run'}};
    const read=f=>readFile(path.join(root,'dist-docs',f),'utf8');
    await build(cfg,root); const basePage=await read('docs/index.html'),sitemap=await read('sitemap.xml'),redirect=await read('docs/old/index.html'),manifest=await read('manifest.json');
    assert.doesNotMatch(await read('404.html'),/<script>/);await assert.rejects(read('index.html'),{code:'ENOENT'});
    await build({...cfg,legacySpa:true},root);
    assert.equal(await read('docs/index.html'),basePage);assert.equal(await read('sitemap.xml'),sitemap);assert.equal(await read('docs/old/index.html'),redirect);assert.equal(await read('manifest.json'),manifest);
    for(const [file,pathname] of [['index.html','/project/'],['404.html','/project/docs/old/thing/']]){
        const html=await read(file),script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
        assert.ok(html.includes('sha256-'+createHash('sha256').update(script).digest('base64')));
        assert.match(html,/name="robots" content="noindex"/);assert.match(html,/href="\/project\/docs\/"/);
        let target, onHashChange;
        const location={pathname,search:'',hash:'#/docs/old#run',replace:v=>{target=v;}};
        runInNewContext(script,{URLSearchParams,location,addEventListener:(name,callback)=>{assert.equal(name,'hashchange');onHashChange=callback;}});
        assert.equal(target,'/project/docs/install/#run');
        location.hash='#/compare';onHashChange();assert.equal(target,'/project/docs/install/#run');
    }
    await assert.rejects(check({...cfg,legacySpa:'true'},root),/legacySpa must/);
    await assert.rejects(check({...cfg,legacySpa:true,redirects:{'/':'/docs/'}},root),/collision/);
    await build(cfg,root);await assert.rejects(read('index.html'),{code:'ENOENT'});assert.doesNotMatch(await read('404.html'),/<script>/);
    // A real home remains a normal document; only its compatibility script is added.
    await build({legacySpa:true},root);
    assert.match(await read('index.html'),/Home &amp; hello/);assert.match(await read('index.html'),/<script>/);
    assert.doesNotMatch(await read('guide/setup/index.html'),/<script>/);
});

test('legacy SPA and direct redirects agree on configured fragments',async t=>{
    const {root}=await fixture(t);
    for(const base of ['/','/pkg/']){
        for(const legacySpa of [false,true]){
            const redirects={'/fixed/':'/guide/setup/#run','/plain/':'/guide/setup/'};
            await build({base,legacySpa,headingIds:'github',redirects},root);
            for(const alias of ['fixed','plain']){
                const html=await readFile(path.join(root,'dist-docs',alias,'index.html'),'utf8');
                const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
                assert.ok(html.includes('sha256-'+createHash('sha256').update(script).digest('base64')));
                let target;
                runInNewContext(script,{location:{hash:'#incoming',replace:v=>{target=v;}}});
                const expected=base+'guide/setup/'+(legacySpa&&alias==='fixed'?'#run':'#incoming');
                assert.equal(target,expected);
                if(legacySpa){
                    const aliases=Object.entries(redirects).map(([from,to])=>[from,base.slice(0,-1)+to]);
                    assert.equal(legacyDestination({pathname:base,hash:'#/'+alias+'#incoming',search:''},base,[],aliases),target);
                }
            }
        }
    }
});

test('legacy SPA preview serves safe generated fallback only to valid local requests',async t=>{
    const {root}=await fixture(t),cfg={base:'/project/',legacySpa:true};
    await writeFile(path.join(root,'lume.config.mjs'),'export default '+JSON.stringify(cfg));
    await build(cfg,root);
    const cli=fileURLToPath(new URL('../src/cli.js',import.meta.url));
    const child=spawn(process.execPath,[cli,'preview','4198'],{cwd:root,stdio:['ignore','pipe','pipe']});
    t.after(()=>child.kill());await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('exit',reject);});
    const origin='http://127.0.0.1:4198';
    const expected=await readFile(path.join(root,'dist-docs/404.html'),'utf8');
    const missing=await fetch(origin+'/project/missing/');assert.equal(missing.status,404);assert.equal(await missing.text(),expected);
    const head=await fetch(origin+'/project/missing/',{method:'HEAD'});assert.equal(head.status,404);assert.equal(await head.text(),'');
    for(const [url,options] of [['/elsewhere/',{}],['/project/%2Fbad',{}],['/project/missing/',{method:'POST'}]]){
        const response=await fetch(origin+url,options);assert.equal(response.status,404);assert.doesNotMatch(await response.text(),/<script>/,url);
    }
    await new Promise((resolve,reject)=>get(origin+'/project/missing/',{headers:{Host:'other.invalid'}},response=>{
        let body='';response.on('data',chunk=>body+=chunk);response.on('end',()=>{try{assert.equal(response.statusCode,404);assert.doesNotMatch(body,/<script>/);resolve();}catch(error){reject(error);}});
    }).on('error',reject));
    await rm(path.join(root,'dist-docs/404.html'));
    await writeFile(path.join(root,'sentinel.txt'),'PRIVATE_SENTINEL');
    await symlink(path.join(root,'sentinel.txt'),path.join(root,'dist-docs/404.html'));
    for(const route of ['/project/404.html','/project/missing/']){
        const response=await fetch(origin+route);assert.equal(response.status,404);assert.doesNotMatch(await response.text(),/PRIVATE_SENTINEL|<script>/);
    }
});

test('site-wide collection stays outside the docs version chooser',async t=>{
    const {root}=await fixture(t);
    await mkdir(path.join(root,'older'));await mkdir(path.join(root,'landing'));
    await writeFile(path.join(root,'older/index.md'),'# Old');
    await writeFile(path.join(root,'landing/index.md'),'# Documentation versions\n\n[Current](/docs/) and [Older](/docs/1.0/)');
    const latest={label:'Current',source:'docs',entry:'/docs/'};
    const old={label:'Older',source:'older',entry:'/docs/1.0/',noindex:true};
    const landing={label:'Site pages',source:'landing',entry:'/versions/',versioned:false,search:false};
    for(const base of ['/','/pkg/']){
        const cfg={entry:'/docs/',base,siteUrl:'https://docs.example.invalid'+base,sitemap:true,search:true,
            theme:{links:[{text:'Versions',href:'/versions/'}]},collections:[latest,old,landing]};
        await build(cfg,root);
        const read=f=>readFile(path.join(root,'dist-docs',f),'utf8');
        const intro=await read('docs/index.html'), older=await read('docs/1.0/index.html'), catalogue=await read('versions/index.html');
        for(const doc of [intro,older]){
            const picker=doc.match(/<nav aria-label="Documentation versions"[^>]*>(.*?)<\/nav>/s)?.[1];
            assert.ok(picker);assert.match(picker,/Current/);assert.match(picker,/Older/);
            assert.doesNotMatch(picker,/Site pages|versions\//);
            assert.ok(doc.includes('href="'+base+'versions/"'));
        }
        assert.doesNotMatch(catalogue,/aria-label="Documentation versions"|class="search-link"|<script>/);
        assert.ok(catalogue.includes('href="'+base+'docs/"'));
        assert.ok(catalogue.includes('href="'+base+'docs/1.0/"'));
        const sitemap=await read('sitemap.xml');
        assert.ok(sitemap.includes('https://docs.example.invalid'+base+'versions/'));
        assert.ok(!sitemap.includes('https://docs.example.invalid'+base+'docs/1.0/'));
        const manifest=JSON.parse(await read('manifest.json'));
        assert.ok(manifest.some(page=>page.route==='/versions/'));
        await assert.rejects(read('versions/_search/index.html'),{code:'ENOENT'});
        await assert.rejects(check({...cfg,collections:[latest,old,{...landing,versioned:'false'}]},root),/Each collection/);
        await assert.rejects(check({...cfg,collections:[latest,old,{...landing,entry:'/DOCS/'}]},root),/entries must be distinct/);
        await writeFile(path.join(root,'landing/index.md'),'# Documentation versions\n\n[Current](/docs/)');
        await build({...cfg,collections:[latest,landing]},root);
        await writeFile(path.join(root,'landing/index.md'),'# Documentation versions\n\n[Current](/docs/) and [Older](/docs/1.0/)');
        assert.doesNotMatch(await read('docs/index.html'),/aria-label="Documentation versions"/);
    }
});

test('page links use the source file and final route once per page, with no client code', async t => {
    const {root,set}=await fixture(t);
    await set('index.md','---\nlayout: home\ntitle: Cookbook\n---\n[Read](guide/setup.md#run)');
    await set('guide/setup.md','---\ntitle: "Tea <script> & toast"\n---\n## Run\n[Home](../index.md)');
    const calls=[];
    const theme={
        links:[{text:'Contents',href:'/'}],
        async pageLinks(page){
            assert.ok(Object.isFrozen(page));
            calls.push(page);
            if(page.route==='/')return [];
            return [
                {text:'Edit '+page.title,href:'https://example.org/edit/docs/'+page.file+'?a=1&b=2'},
                {text:'Recipe index',href:'/'}
            ];
        }
    };
    const expected=[
        {file:'index.md',title:'Cookbook',route:'/',collection:undefined},
        {file:'guide/setup.md',title:'Tea <script> & toast',route:'/cook/',collection:undefined}
    ];
    const read=f=>readFile(path.join(root,'dist-docs',f),'utf8');
    for(const base of ['/','/manual/']){
        const cfg={base,theme,frontmatter:true,search:true,redirects:{'/old/':'/cook/'},
            githubSource:{repository:'demo/book',commit:'1'.repeat(40)},
            navigation:[{title:'Book',pages:[{file:'index.md'},{file:'guide/setup.md',route:'/cook/',title:'Recipe'}]}]};
        for(const run of [check,build]){
            calls.length=0;
            await run(cfg,root);
            assert.deepEqual(calls,expected);
        }
        const html=await read('cook/index.html');
        assert.match(html,/class="source-link".*View source on GitHub.*<nav class="page-links" aria-label="Page links">.*class="pager"/s);
        assert.ok(html.includes('href="https://example.org/edit/docs/guide/setup.md?a=1&amp;b=2">Edit Tea &lt;script&gt; &amp; toast</a>'));
        assert.ok(html.includes('href="'+base+'">Recipe index</a>'));
        assert.ok(html.includes('href="'+base+'">Contents</a>'));
        assert.doesNotMatch(html,/<script|<iframe/);
        for(const file of ['index.html','_search/index.html','404.html','old/index.html','manifest.json']){
            assert.doesNotMatch(await read(file),/page-links|Recipe index|example\.org\/edit/);
        }
    }
});

test('collections inherit or replace page links and can target a different collection', async t => {
    const {root}=await fixture(t);
    await mkdir(path.join(root,'past'));
    await writeFile(path.join(root,'past/index.md'),'# Archive');
    const cfg={base:'/book/',theme:{pageLinks:({file,collection})=>[{text:'Edit '+collection,href:'https://example.org/edit/'+file}]},
        collections:[
            {label:'Latest',source:'docs',entry:'/current/'},
            {label:'Archive',source:'past',entry:'/past/',theme:{pageLinks:()=>[{text:'Use current guide',href:'/current/guide/setup/'}]}}
        ]};
    await build(cfg,root);
    const read=f=>readFile(path.join(root,'dist-docs',f,'index.html'),'utf8');
    assert.match(await read('current/guide/setup'),/href="https:\/\/example.org\/edit\/guide\/setup.md">Edit Latest/);
    assert.match(await read('past'),/href="\/book\/current\/guide\/setup\/">Use current guide/);
    assert.doesNotMatch(await read('past'),/example\.org/);
});

test('page link errors identify the page and preserve the last valid site', async t => {
    const {root,set}=await fixture(t);
    await set('index.md','---\npageLinks: javascript:bad\n---\n# Home');
    await build({frontmatter:true},root);
    const read=()=>readFile(path.join(root,'dist-docs/index.html'),'utf8');
    const before=await read();
    assert.doesNotMatch(before,/page-links|javascript:bad/);
    await assert.rejects(check({theme:{pageLinks:[]}},root),/theme\.pageLinks must be a function/);
    for(const bad of [undefined,'<b>markup</b>',[{text:' ',href:'/'}],
        ...['/missing/','/guide/setup/#run','//host/','javascript:alert(1)','https://user:pw@example.org/','/../','/a\\b/','https://a/\n'].map(href=>[{text:'Go',href}])]){
        const theme={pageLinks:({route})=>route==='/'?[]:bad};
        for(const run of [check,build]){
            await assert.rejects(run({theme,frontmatter:true},root),/theme\.pageLinks failed for guide\/setup.md \(\/guide\/setup\/\)/);
        }
    }
    const theme={async pageLinks(){throw Error('missing project');}};
    await assert.rejects(build({theme,frontmatter:true},root),/theme\.pageLinks failed for index.md .*missing project/);
    assert.equal(await read(),before);
    await set('index.md','[Missing](absent.md)');
    await assert.rejects(check({theme},root),/Broken or unsafe URL/);
});

test('installed search client prioritizes exact matching destination labels and restores static reading order',async t=>{
    const {root,set}=await fixture(t);
    await set('index.md','# Guide\n\n## repeat(): use a list\n\n## Setup: safety');
    await set('guide/setup.md','# repeat()\n\n## Setup\n\n## Run');
    await build({search:true},root);
    const source=await readFile(path.join(root,'dist-docs/_lume/search.js'),'utf8');
    assert.match(source,/Lume\.repeat\(list,store,'items'/);
    assert.match(source,/Lume\.watch\(store,'query'/);
    assert.doesNotMatch(source,/Lume\.effect\(/);
    const row=(title,heading='')=>({text:title+(heading?' › '+heading:''),label:heading||title,blocks:[]});
    const rows=[row('Guide'),row('Guide','repeat(): use a list'),row('Guide','Setup: safety'),row('repeat()'),row('repeat()','Setup'),row('repeat()','Run'),row('Other','<script>')];
    const entries=searchEntries(rows,false);
    const search=q=>rankSearch(entries,q,false).ordered.filter(r=>!r.hidden).map(r=>r.id);
    assert.deepEqual(search('REPEAT'),[3,1,4,5]);assert.deepEqual(search('setup'),[4,2]);assert.deepEqual(search('repeat()'),[3,1,4,5]);
    assert.deepEqual(search('<script>'),[6]);assert.deepEqual(search('not found'),[]);
    assert.equal(searchStatus(0,false).text,'No matching titles or headings');
    assert.deepEqual(search(''),[0,1,2,3,4,5,6]);assert.equal(searchStatus(7,false).text,'7 entries');
});

test('body search is separately opt-in, safe, section-scoped, and excludes fenced code',async t=>{
    const {root,set}=await fixture(t);
    const read=f=>readFile(path.join(root,'dist-docs',f),'utf8');
    await set('index.md','# Home\n\nProse before headings.\n\n## Alpha\n\nContains `inlineName` and `" onmouseover="<script>alert(1)</script>`.\n\n```js\nfencedOnlySecret\n```\n\n## Beta\n\nSecond section phrase.');
    await set('guide/setup.md','# Setup\n\nUnrelated prose.');
    await mkdir(path.join(root,'old'));await writeFile(path.join(root,'old/index.md'),'# Old\n\noldCollectionToken');
    const cfg={base:'/project/',entry:'/docs/',search:true,collections:[{label:'Current',source:'docs',entry:'/docs/'},{label:'Old',source:'old',entry:'/old/'}]};
    await build(cfg,root);
    const reading=await read('docs/index.html'),plain=await read('old/_search/index.html'),plainScript=await read('_lume/search.js');
    await build({...cfg,collections:[{...cfg.collections[0],search:'body'},cfg.collections[1]]},root);
    const body=await read('docs/_search/index.html');
    assert.equal(await read('docs/index.html'),reading);
    assert.equal(await read('old/_search/index.html'),plain);
    assert.equal(await read('_lume/search.js'),plainScript);
    assert.match(body,/src="\/project\/_lume\/search-body.js"/);
    assert.match(body,/data-body="\[&quot;Prose before headings\.&quot;\]"/);
    assert.match(body,/inlineName/);assert.match(body,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.doesNotMatch(body,/fencedOnlySecret|oldCollectionToken|<script>alert/);
    assert.doesNotMatch(body,/connect-src/);
    assert.match(body,/data-body="\[&quot;Second section phrase\.&quot;\]"><a href="\/project\/docs\/#user-content-beta"/);
    const source=await read('_lume/search-body.js');assert.match(source,/mountSearch\(true,false,false\)/);
    const row=(title,heading,blocks)=>({text:title+(heading?' › '+heading:''),label:heading||title,blocks});
    const entries=searchEntries([row('Guide','',['find exact phrase']),row('Guide','Alpha',['find exact','phrase']),row('Exact phrase','',[]),row('Other','',['find exact phrase longer than other block'])],true);
    const search=q=>rankSearch(entries,q,true).ordered.filter(r=>!r.hidden).map(r=>r.id);
    assert.deepEqual(search('phrase exact'),[2,0,3]);assert.deepEqual(search('missing'),[]);
    assert.equal(searchStatus(0,true).text,'No matching titles, headings or prose');assert.deepEqual(search(''),[0,1,2,3]);
});

test('optional body markup is subject to the existing 4 MiB index limit',async()=>{
    const {renderSearch}=await import('../src/search.js');
    const page={title:'Large',route:'/',headings:[],ids:new Set(),tree:{type:'root',children:[{type:'element',tagName:'p',properties:{},children:[{type:'text',value:'<'.repeat(1100000)}]}]}};
    await assert.throws(()=>renderSearch({search:'body',base:'/',title:'Test',theme:{css:[]},entry:'/'},[page]),/Search index exceeds 4 MiB/);
});

test('plain Markdown suffixes share navigation, aliases, routes and safety checks',async t=>{
    const {root,set}=await fixture(t), source=path.join(root,'docs');
    await rename(path.join(source,'index.md'),path.join(source,'README.markdown'));
    await rename(path.join(source,'guide/setup.md'),path.join(source,'guide/setup.MARKDOWN'));
    await set('README.markdown','# Home\n\n[Setup](guide/setup.MARKDOWN#old-run)\n\n<script>bad()</script>');
    await set('guide/setup.MARKDOWN','# Setup\n\n## Run\n\n[Home](../README.markdown)');
    await set('guide/index.markdown','# Guide\n\n[Setup](setup.MARKDOWN#run)');
    await set('guide/extra.md','No title heading');
    await set('.hidden.markdown','---\ndraft: true\n---');
    for(const base of ['/','/project/']){
        const cfg={base,frontmatter:true,search:true,siteUrl:'https://example.invalid'+base,
            headingAliases:{'guide/setup.MARKDOWN':{'old-run':'run'}},navigation:[{title:'Docs',directory:'.'}]};
        assert.equal((await build(cfg,root)).pages,4);
        const read=f=>readFile(path.join(root,'dist-docs',f),'utf8');
        const home=await read('index.html'), setup=await read('guide/setup/index.html');
        assert.ok(home.includes(base+'guide/setup/#user-content-old-run'));
        assert.ok(setup.includes('href="'+base+'"'));
        assert.match(setup,/id="user-content-old-run"/);
        assert.match(await read('guide/extra/index.html'),/<h1>extra<\/h1>/);
        assert.doesNotMatch(home,/bad\(\)/);
        assert.match(home,/rel="canonical" href="https:\/\/example.invalid/);
        const explicit={...cfg,navigation:[{title:'Docs',pages:['README.markdown','guide/index.markdown','guide/setup.MARKDOWN','guide/extra.md'].map(file=>({file}))}]};
        assert.equal((await check(explicit,root)).pages,4);
        await set('guide/setup.md','# Conflict');
        await assert.rejects(check(cfg,root),/collision/i);
        await rm(path.join(source,'guide/setup.md'));
        await set('index.md','# Conflict');await assert.rejects(check(cfg,root),/collision/i);await rm(path.join(source,'index.md'));
        await set('guide/setup.MARKDOWN','---\ndraft: true\n---\n# Draft');await assert.rejects(build(cfg,root),/draft content/);
        assert.equal(await read('index.html'),home);
        await set('guide/setup.MARKDOWN','# Setup\n\n## Run\n\n[Outside](../../secret.markdown)');await assert.rejects(check(cfg,root),/Broken or unsafe URL/);
        await set('guide/setup.MARKDOWN','# Setup\n\n## Run\n\n[Home](../README.markdown)');
        await symlink('setup.MARKDOWN',path.join(source,'guide/unsafe.markdown'));await assert.rejects(check(cfg,root),/Symlink/);await rm(path.join(source,'guide/unsafe.markdown'));
    }
});
