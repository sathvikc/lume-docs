// Replay in a disposable consumer with installed Lume Docs 0.31.1.
// Usage: node verify-markdown-parts.mjs <checkout> <consumer>
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync,spawnSync,spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {createHash} from 'node:crypto';
import {compose} from '../../docs/reference/compose-markdown.mjs';
const [checkout,consumer]=process.argv.slice(2).map(p=>resolve(p));
process.chdir(consumer);
const sha=b=>createHash('sha256').update(b).digest('hex');
const current='e46610bf29efb731fa28e6fc8da7fff8c9ea88d4',prior='d6a626d9e51f0701cc1902a8a3f52e7b5d7048f6';
const web='docs/iconify-icon/add-api-provider.md',react='docs/icon-components/react/add-api-provider.md',provider='docs/api/providers.md';
const prefix='partials/icon-components/functions/add-api-provider/';
const pins={
    [web]:'87ca6e993b0161d7ec97c7fa631a599f25afda77',
    [react]:'f8a4b03d03d2cc94d5796b68a745bdb9c50ba50e',
    [provider]:'d6220b9399fc4ce04c6bf898fddbe75cc70a285f',
    [prefix+'intro.md']:'c5ced835e1ee8565c9121b5fa68c1e7c2bdecec5',
    [prefix+'props.md']:'3757f80f15d9a418b14f7966a9b3b9582b48cb01',
    [prefix+'footer.md']:'de3d5d2eafe2a521d5e2214ba804ca3247491ed0',
    'license.txt':'b79df94b21172b89f33b07e7f186f9893adb6ccc'
};
const git=(...args)=>execFileSync('git',['-C',checkout,...args],{encoding:'utf8'});
const source=(commit,file)=>{
    assert.equal(git('rev-parse',commit+':'+file).trim(),pins[file]);
    return git('show',commit+':'+file);
};
const pinned=(commit,file)=>'https://github.com/iconify/website/blob/'+commit+'/'+file;
const put=async(file,body)=>{await fs.mkdir(dirname(file),{recursive:true});await fs.writeFile(file,body)};
const read=file=>fs.readFile(file,'utf8');
const cli=command=>spawnSync(process.execPath,['node_modules/lume-docs/src/cli.js',command],{encoding:'utf8'});
const run=command=>{const r=cli(command);assert.equal(r.status,0,r.stderr);return r.stdout};
assert.equal(run('--version').trim(),'0.31.1');
const inventory=async dir=>Object.fromEntries(await Promise.all((await fs.readdir(dir,{recursive:true,withFileTypes:true})).filter(e=>e.isFile()).map(async e=>{const f=join(e.parentPath,e.name);return [f.slice(dir.length+1),sha(await fs.readFile(f))]})));
const heading=text=>text.match(/^# [^\n]+/m)[0];
const adapt=text=>text.replace(/\[(?:func|var|prop|type)\](?=[^\n]*`)/g,'');
const plan=[
    {page:'index.md',parts:['index.md']},
    {page:web,parts:['web-title.md','shared/intro.md','usage.md','shared/props.md','shared/footer.md','web-source.md']},
    {page:react,parts:['react-title.md','shared/intro.md','usage.md','shared/props.md','shared/footer.md','react-source.md']},
    {page:provider,parts:['provider.md']},
    {page:'source-license.md',parts:['source-license.md']}
];
async function prepare(commit,input){
    const webBody=source(commit,web),reactBody=source(commit,react);
    for(const body of [webBody,reactBody])for(const part of ['intro','props','footer'])assert(body.includes('`include icon-components/functions/add-api-provider/'+part+'`'));
    assert(webBody.includes('## Usage')&&reactBody.includes('## Usage'));
    await put(input+'/web-title.md',heading(webBody)+'\n');
    await put(input+'/react-title.md',heading(reactBody)+'\n');
    await put(input+'/usage.md','## Usage\n');
    for(const key of ['intro','props','footer'])await put(input+'/shared/'+key+'.md',adapt(source(commit,prefix+key+'.md')));
    // Preserve actual heading and first paragraph only; other Iconify
    // animation/formatting/replacement dialects are outside this recipe.
    const p=source(commit,provider).match(/^# Iconify API providers\n\n([^\n]+)\n/m);
    assert(p);await put(input+'/provider.md','# Iconify API providers\n\n'+p[1]+'\n\n[Original source]('+pinned(commit,provider)+').\n');
    for(const [name,file] of [['web',web],['react',react]])await put(input+'/'+name+'-source.md','Source excerpt: [original page]('+pinned(commit,file)+'), [intro]('+pinned(commit,prefix+'intro.md')+'), [parameters]('+pinned(commit,prefix+'props.md')+'), [footer]('+pinned(commit,prefix+'footer.md')+').\n');
    await put(input+'/index.md','# Iconify shared API reference sample\n\n[Web](/'+web+') · [React](/'+react+') · [Providers](/'+provider+') · [Source license](source-license.md).\n');
    await put(input+'/source-license.md','# Source license\n\nIconify documentation © 2020-PRESENT Vjacheslav Trushkin. [Pinned Apache 2.0 license]('+pinned(commit,'license.txt')+').\n\n```text\n'+source(commit,'license.txt').trimEnd()+'\n```\n');
}
await prepare(current,'parts-current');await prepare(prior,'parts-prior');
// Real old package does not expand the actual upstream inline include marker.
await put('raw/index.md',heading(source(current,web))+'\n\n`include icon-components/functions/add-api-provider/intro`\n');
await put('lume.config.mjs',"export default {source:'raw'}\n");run('build');
const raw=await read('dist-docs/index.html');assert(raw.includes('include icon-components/functions/add-api-provider/intro'));assert(!raw.includes('adds API provider.'));
for(const [input,output] of [['parts-current','generated-current'],['parts-prior','generated-prior']]){
    await compose(plan,input,output);
    const before=await inventory(output);
    await compose(plan,input,output);assert.deepEqual(await inventory(output),before);
    const map=JSON.parse(await read(output+'/.lume-parts.json'));
    for(const page of [web,react]){
        const generated=(await read(output+'/'+page)).split('\n');
        assert.equal(sha(await fs.readFile(output+'/'+page)),map.pages[page].sha256);
        for(const range of map.pages[page].ranges){
            const bytes=await fs.readFile(range.file);assert.equal(sha(bytes),range.sha256);
            const lines=bytes.toString('utf8').replace(/\r\n?/g,'\n').replace(/\n+$/,'').split('\n');
            assert.deepEqual(generated.slice(range.start-1,range.end),lines);
        }
    }
}
const originalPrior=await inventory('generated-prior'),originalCurrent=await inventory('generated-current');
// Verify the public recipe command, not only its imported helper.
await put('parts-plan.json',JSON.stringify(plan));
execFileSync(process.execPath,[fileURLToPath(new URL('../../docs/reference/compose-markdown.mjs',import.meta.url)),'parts-plan.json','parts-current','generated-current']);
assert.deepEqual(await inventory('generated-current'),originalCurrent);
const config=base=>({base,headingIds:'github',search:'body',entry:'/current/',collections:[
    {label:'Current source snapshot',source:'generated-current',entry:'/current/'},
    {label:'Earlier source snapshot',source:'generated-prior',entry:'/prior/',noindex:true}
]});
const writeConfig=base=>put('lume.config.mjs','export default '+JSON.stringify(config(base))+'\n');
const results={mounts:[],diagnostics:[],denials:0};
async function preview(base,files){
    const reserve=createServer();await new Promise(r=>reserve.listen(0,'127.0.0.1',r));const port=reserve.address().port;await new Promise(r=>reserve.close(r));
    const child=spawn(process.execPath,['node_modules/lume-docs/src/cli.js','preview',String(port)],{stdio:['ignore','pipe','pipe']});
    let out='';child.stdout.on('data',b=>out+=String(b));
    try{
        const stop=Date.now()+10000;while(!out.includes('Preview:')){assert(child.exitCode===null&&Date.now()<stop,'Preview startup');await new Promise(r=>setTimeout(r,30));}
        const origin='http://127.0.0.1:'+port;let pairs=0;
        for(const f of Object.keys(files).filter(f=>!f.startsWith('.'))){
            const url=origin+base+f.replace(/index\.html$/,'');const get=await fetch(url),head=await fetch(url,{method:'HEAD'});
            assert.equal(get.status,200);assert.equal(sha(Buffer.from(await get.arrayBuffer())),files[f]);assert.equal(head.status,200);assert.equal(head.headers.get('content-type'),get.headers.get('content-type'));pairs++;
        }
        for(const p of ['parts-current/shared/footer.md','current/.lume-parts.json'])assert.equal((await fetch(origin+base+p)).status,404);
        return pairs;
    }finally{if(child.exitCode===null)await new Promise(r=>{child.once('exit',r);child.kill()})}
}
for(const base of ['/','/project/']){
    await writeConfig(base);run('check');run('build');const files=await inventory('dist-docs');
    run('build');assert.deepEqual(await inventory('dist-docs'),files);
    for(const [scope,commit] of [['current',current],['prior',prior]]){
        for(const path of [web,react]){
            const html=await read('dist-docs/'+scope+'/'+path.slice(0,-3)+'/index.html');
            assert(!html.includes('include icon-components/'));assert(!html.includes('[func]'));
            assert(html.includes('adds API provider.')&&html.includes('Provider ID.')&&html.includes('API configuration object.'));
            const article=html.match(/<article(?: [^>]*)?>([\s\S]*?)<\/article>/)[1];
            assert.equal(article.split('href="'+base+scope+'/docs/api/providers/"').length-1,2);
            assert(html.includes('id="usage"')&&html.includes('href="#usage"'));
            assert(html.includes(pinned(commit,path))&&html.includes(pinned(commit,prefix+'intro.md')));
            assert(!html.includes('<script'));
        }
    }
    const search=await read('dist-docs/current/_search/index.html');
    assert(search.includes(base+'current/'+web.slice(0,-3)+'/#usage'));assert(!search.includes(base+'prior/'));
    assert(!(await fs.readdir('dist-docs/current')).includes('.lume-parts.json'));
    results.mounts.push({base,files:Object.keys(files).length,pages:10,getHeadPairs:await preview(base,files)});
    const footer=await read('parts-current/shared/footer.md');
    try{
        // Real shared source edit breaks both consuming pages; check stops
        // on the first and the composition map identifies the reviewed part.
        await put('parts-current/shared/footer.md',footer.replace('/docs/api/providers.md','/docs/api/providers.md#missing-probe'));
        await compose(plan,'parts-current','generated-current');
        const map=JSON.parse(await read('generated-current/.lume-parts.json'));
        const response=cli('check');assert.equal(response.status,1);
        const match=response.stderr.match(/Broken or unsafe URL in Current source snapshot (\S+\.md):(\d+):(\d+):/);
        assert(match,response.stderr);
        const [,page,line,col]=match,range=map.pages[page].ranges.find(r=>+line>=r.start&&+line<=r.end);
        assert.equal(range.file,'parts-current/shared/footer.md');assert.equal(+line-range.start+range.sourceStart,1);
        assert.equal(+col,5);
        assert.equal(cli('build').status,1);assert.deepEqual(await inventory('dist-docs'),files);
        assert.deepEqual(await inventory('generated-prior'),originalPrior);
        results.diagnostics.push({base,page,line:+line,col:+col,part:range.file,sourceLine:1});
    }finally{await put('parts-current/shared/footer.md',footer);await compose(plan,'parts-current','generated-current');}
    assert.deepEqual(await inventory('generated-current'),originalCurrent);
    run('build');assert.deepEqual(await inventory('dist-docs'),files);
}
// Controlled current-only edit and page removal show real regeneration,
// not a fake duplicate archive or automatic cross-version import.
const footer=await read('parts-current/shared/footer.md'),archivedSite=await inventory('dist-docs/prior');
await put('parts-current/shared/footer.md',footer+'\nControlled current-copy change.\n');
await compose(plan,'parts-current','generated-current');
for(const page of [web,react])assert((await read('generated-current/'+page)).includes('Controlled current-copy change.'));
run('build');
for(const page of [web,react])assert((await read('dist-docs/current/'+page.slice(0,-3)+'/index.html')).includes('Controlled current-copy change.'));
assert.deepEqual(await inventory('dist-docs/prior'),archivedSite);
assert.deepEqual(await inventory('generated-prior'),originalPrior);
await put('parts-current/shared/footer.md',footer);
await compose([...plan,{page:'temporary.md',parts:['index.md']}],'parts-current','generated-current');
run('build');assert((await fs.readdir('dist-docs/current')).includes('temporary'));
await compose(plan,'parts-current','generated-current');
run('build');assert(!(await fs.readdir('dist-docs/current')).includes('temporary'));
assert.deepEqual(await inventory('generated-current'),originalCurrent);
// Explicit denial probes leave previously valid generated bytes untouched.
await put('parts-current/marker.md','{{#include ../secret.md}}\n');
await put('parts-current/vitepress.md','<!--@include: https://example.invalid/a.md-->\n');
await put('parts-current/iconify.md','`include shared/footer`\n');
await put('parts-current/frontmatter.md','---\ntitle: Hidden\n---\n');
await put('parts-current/invalid.md',Buffer.from([0xff,0xfe]));
await fs.symlink('../parts-prior/shared/footer.md','parts-current/symlink.md').catch(e=>{if(e.code!=='EEXIST')throw e});
await fs.symlink('../parts-prior/shared','parts-current/symlink-dir').catch(e=>{if(e.code!=='EEXIST')throw e});
for(const part of ['../secret.md','/absolute.md','https://example.invalid/a.md','marker.md','vitepress.md','iconify.md','frontmatter.md','invalid.md','symlink.md','symlink-dir/footer.md','missing.md']){
    await assert.rejects(compose([{page:'index.md',parts:[part]}],'parts-current','generated-current'));
    assert.deepEqual(await inventory('generated-current'),originalCurrent);results.denials++;
}
await assert.rejects(compose([{page:'index.md',parts:['index.md']},{page:'INDEX.md',parts:['index.md']}],'parts-current','generated-current'));results.denials++;
await put('unowned/keep.md','# keep');await assert.rejects(compose(plan,'parts-current','unowned'));assert.equal(await read('unowned/keep.md'),'# keep');results.denials++;
await assert.rejects(compose(plan,'parts-current','parts-current'));results.denials++;
await fs.symlink('parts-current','linked-input').catch(e=>{if(e.code!=='EEXIST')throw e});
await fs.symlink('unowned','linked-output').catch(e=>{if(e.code!=='EEXIST')throw e});
await assert.rejects(compose(plan,'linked-input','generated-current'));results.denials++;
await assert.rejects(compose(plan,'parts-current','linked-output'));assert.equal(await read('unowned/keep.md'),'# keep');results.denials++;
await fs.mkdir('generated-current/unexpected-empty');
await assert.rejects(compose(plan,'parts-current','generated-current'));
await fs.rmdir('generated-current/unexpected-empty');results.denials++;
assert.deepEqual(await inventory('generated-current'),originalCurrent);
// Ownership denials include the precise peer regression, complete file bytes,
// marker bytes, directory names and symlink destinations (never traverse them).
const snapshot=async dir=>Object.fromEntries(await Promise.all((await fs.readdir(dir,{recursive:true,withFileTypes:true})).map(async e=>{
    const f=join(e.parentPath,e.name);
    return [f.slice(dir.length+1),e.isSymbolicLink()?['link',await fs.readlink(f)]:e.isDirectory()?['directory']:['file',sha(await fs.readFile(f))]];
})));
const deny=async(dir,proposed=plan)=>{
    const before=await snapshot(dir);
    await assert.rejects(compose(proposed,'parts-current',dir));
    assert.deepEqual(await snapshot(dir),before);results.denials++;
};
await put('bad-marker/keep.md','# hand-written\n');
await put('bad-marker/.lume-parts.json',JSON.stringify({version:1,pages:{'keep.md':null}}));
await deny('bad-marker');
const badEntry={sha256:sha('# not this file\n'),ranges:[{file:'parts-current/index.md',start:1,end:1,sourceStart:1,sha256:'a'.repeat(64)}]};
await put('bad-marker/.lume-parts.json',JSON.stringify({version:2,pages:{'keep.md':badEntry}}));
await deny('bad-marker');
const markerFile='generated-current/.lume-parts.json',markerText=await read(markerFile);
const mutateMarker=async change=>{
    const map=JSON.parse(markerText);change(map);
    await put(markerFile,JSON.stringify(map));await deny('generated-current');
    await put(markerFile,markerText);
};
for(const change of [
    m=>m.pages=null,m=>m.pages=[],m=>m.pages={},m=>m.pages[web]=null,
    m=>m.pages[web].ranges=[],m=>m.pages[web].sha256='g'.repeat(64),
    m=>m.pages[web].ranges[0].file='../secret.md',
    m=>m.pages[web].ranges[0].file='parts-current/index.md\n',
    m=>m.pages[web].ranges[0].start=1.5,
    m=>m.pages[web].ranges[0].end=0,
    m=>m.pages[web].ranges[0].end=Number.MAX_SAFE_INTEGER,
    m=>m.pages[web].ranges[0].sourceStart=2,
    m=>m.pages[web].ranges[0].sha256='a'.repeat(64)+'\n',
    m=>m.pages[web].ranges[1].start++,
    m=>m.pages[web].ranges.at(-1).end++,
    m=>m.pages[web].ranges[0].extra=true,
    m=>m.pages['Docs/new.md']=m.pages[web],
    m=>m.pages['docs/iconify-icon/ADD-API-PROVIDER.md']=m.pages[web],
])await mutateMarker(change);
const original=await read('generated-current/'+web);
await put('generated-current/'+web,original+'Hand edit.\n');await deny('generated-current');await put('generated-current/'+web,original);
await put('generated-current/docs/extra.md','Keep me.\n');await deny('generated-current');await fs.unlink('generated-current/docs/extra.md');
await fs.unlink('generated-current/'+web);await deny('generated-current');await put('generated-current/'+web,original);
await fs.symlink('../unowned/keep.md','generated-current/other.md');await deny('generated-current');await fs.unlink('generated-current/other.md');
await fs.symlink('../unowned','generated-current/linked-dir');await deny('generated-current');await fs.unlink('generated-current/linked-dir');
assert.equal(await read('unowned/keep.md'),'# keep');
await fs.mkdir('empty-output');await deny('empty-output');
for(const names of [['Guide/a.md','guide/b.md'],['guide/One/a.md','guide/one/b.md'],['a.md','a.md/b.md'],['guide/é.md','guide/e\u0301.md'],['guide\n/a.md','guide/b.md']]){
    await deny('generated-current',names.map(page=>({page,parts:['index.md']})));
}
for(const output of ['.','..','/tmp','../unowned','unowned/keep.md']){
    await assert.rejects(compose(plan,'parts-current',output));results.denials++;
}
assert.deepEqual(await inventory('generated-current'),originalCurrent);
console.log(JSON.stringify(results,null,2));
