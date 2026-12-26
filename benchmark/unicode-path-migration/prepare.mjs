// Controlled pinned source excerpts, not a generic Unicode importer.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,writeFile,readFile,readdir,rm,symlink} from 'node:fs/promises';
import path from 'node:path';
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import {visit} from 'unist-util-visit';
import {exactRules} from '../../examples/http-redirects/export.mjs';
import {validatePairs,sourceReference,oldRequest,encodedPath} from './paths.mjs';

const [checkout,cli,work]=process.argv.slice(2).map(p=>path.resolve(p));
const commit='4da223bd0a25eeedc247696b1de51deafb58563e';
const repo='https://github.com/datawhalechina/self-llm/';
const pins={
 'support_model.md':'525aa74a5cf114a75b0bcba3872cf856fc8cd5ab',
 'LICENSE':'261eeb9e9f8b2b4b0d119366dda99c6fd7d35c64',
 'models/BaiChuan/01-Baichuan2-7B-chat+FastApi+部署调用.md':'17aa5e5e2968bc87627bfa0fc543c1d80c3ac579',
 'models/BaiChuan/03-Baichuan2-7B-chat接入LangChain框架.md':'53f04af75054211ad14a672125a637be73906e41',
 'models/Atom/02-Atom-7B-Chat Lora 微调.md':'f184a461f446778aafd671e238cd333858327f12',
 'models/Atom/03-Atom-7B-Chat 接入langchain搭建知识库助手.md':'71a3e6f292a9cac6ad21b91cab22d0133b108295',
 'models/BaiChuan/images/image1.png':'c697ecf252c46212786d37efd9b253f0f8d7cf62',
 'models/Atom/images/image-1.png':'db65d8e2d537d30e297fba79e23edfb5f5d58872'
};
const pages=[
 ['support_model.md','index.md',null],
 ['models/BaiChuan/01-Baichuan2-7B-chat+FastApi+部署调用.md','baichuan/fastapi.md','## 模型下载:'],
 ['models/BaiChuan/03-Baichuan2-7B-chat接入LangChain框架.md','baichuan/langchain.md','## 模型下载:'],
 ['models/Atom/02-Atom-7B-Chat Lora 微调.md','atom/lora.md','## 指令集构建'],
 ['models/Atom/03-Atom-7B-Chat 接入langchain搭建知识库助手.md','atom/langchain.md','## 模型下载']
];
const assets=[
 ['models/BaiChuan/images/image1.png','assets/baichuan-environment.png'],
 ['models/Atom/images/image-1.png','assets/atom-environment.png'],
 ['LICENSE','LICENSE.txt']
];
const map=validatePairs([...pages.map(([a,b])=>[a,b]),...assets]);
const git=(...args)=>execFileSync('git',['-C',checkout,...args],{maxBuffer:8*1024*1024,timeout:60000});
assert.equal(git('rev-parse','HEAD').toString().trim(),commit);
const inventory=new Set(new TextDecoder('utf-8',{fatal:true}).decode(git('ls-tree','-r','--name-only','-z',commit)).split('\0').filter(Boolean));
const dirs=new Set([...inventory].flatMap(f=>{const parts=f.split('/');return parts.slice(0,-1).map((_,i)=>parts.slice(0,i+1).join('/'));}));
const markdown=[...inventory].filter(f=>f.toLowerCase().endsWith('.md'));
const nonAscii=markdown.filter(f=>/[^\x00-\x7f]/.test(f));
const hash=b=>createHash('sha256').update(b).digest('hex');
const bytes=new Map();
for(const [file,pin] of Object.entries(pins)){
    assert.ok(inventory.has(file),file);
    const data=git('show',commit+':'+file);
    assert.ok(data.length<=2*1024*1024);
    assert.equal(createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex'),pin,file);
    bytes.set(file,data);
}
const parser=unified().use(remarkParse).use(remarkGfm);
const signatures=tree=>{const code=[],headings=[];visit(tree,'code',n=>{code.push({lang:n.lang??'',hash:hash(n.value),meta:n.meta??null});});visit(tree,'heading',n=>{headings.push({depth:n.depth,text:n.children.map(c=>c.value??'').join('')});});return {code,headings};};
const pinnedUrl=(file,dir=false)=>repo+(dir?'tree/':'blob/')+commit+'/'+encodedPath(file);
const relative=(from,to)=>path.posix.relative(path.posix.dirname(from),to);
const corrections=[];
const record=[];
const stale='BaiChuan/01-Baichuan2-7B-chat+FastApi+部署调用.md';
assert.ok(!inventory.has(stale)&&inventory.has('models/'+stale));
function excerpt(file,stop){
    const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes.get(file));
    if(stop){
        const lines=text.split('\n'),index=lines.indexOf(stop);
        assert.ok(index>0);
        return lines.slice(0,index).join('\n')+'\n';
    }
    // Preserve two actual catalogue sections and their authored TOC links.
    const lines=text.split('\n'),sections=['### Baichuan 百川智能','### Atom (llama2)'];
    const todo=['- [Baichuan 百川智能](#baichuan-百川智能)','- [Atom (llama2)](#atom-llama2)'];
    for(const line of todo)assert.ok(lines.includes(line));
    assert.equal(lines[0],'# 已支持模型列表');
    const group=heading=>{const i=lines.indexOf(heading);assert.ok(i>0);const next=lines.findIndex((l,n)=>n>i&&l.startsWith('### '));assert.ok(next>i);return lines.slice(i,next).join('\n').trimEnd();};
    return lines[0]+'\n\n## 目录\n\n'+todo.join('\n')+'\n\n## 已支持模型列表\n\n'+sections.map(group).join('\n\n')+'\n';
}
for(const [from,to,stop] of pages){
    const original=excerpt(from,stop),tree=parser.parse(original),edits=[],local=[],external=[],images=[];
    visit(tree,['link','image','definition'],node=>{
        const raw=node.url;
        if(typeof raw!=='string')throw Error('Expected link destination');
        if(/^[A-Za-z][A-Za-z0-9+.-]*:/.test(raw)){
            assert.ok(/^https?:\/\//.test(raw)&&node.type!=='image','Unreviewed external image/link');return;
        }
        const source=sourceReference(from,raw);
        if(!source)return;
        let file=source.file;
        if(from==='support_model.md'&&file===stale){file='models/'+stale;corrections.push({from,original:raw,missing:source.file,reviewedTarget:file});}
        if(from===pages[3][0]&&['models/Atom/02-Atom-7B-Chat Lora 微调/train.py','models/Atom/02-Atom-7B-Chat Lora 微调/train.sh'].includes(file)){const target='models/Atom/02-Atom-7B-Chat-Lora/'+path.posix.basename(file);assert.ok(!inventory.has(file)&&inventory.has(target));corrections.push({from,original:raw,missing:file,reviewedTarget:target});file=target;}
        let next;
        if(map.has(file)){
            next=relative(to,map.get(file))+source.fragment;
            (node.type==='image'?images:local).push({raw,target:map.get(file),fragment:source.fragment,...(node.type==='image'?{alt:node.alt}: {})});
        }else{
            assert.notEqual(node.type,'image','Unmapped image');
            assert.ok(inventory.has(file)||dirs.has(file),'Missing source target: '+file);
            next=pinnedUrl(file,dirs.has(file))+source.fragment;
            external.push({raw,target:file});
        }
        const start=node.position.start.offset,end=node.position.end.offset,at=original.slice(start,end).lastIndexOf(raw);
        assert.ok(at>=0,'Source destination not found');edits.push([start+at,start+at+raw.length,next]);
    });
    let converted=original;
    for(const [start,end,value] of edits.sort((a,b)=>b[0]-a[0]))converted=converted.slice(0,start)+value+converted.slice(end);
    assert.deepEqual(signatures(parser.parse(converted)),signatures(tree));
    converted+='\n\n[Original source]('+pinnedUrl(from)+') · [Apache-2.0 license]('+relative(to,'LICENSE.txt')+')\n';
    record.push({from,to,converted,...signatures(tree),local,external,images});
}
assert.equal(corrections.length,3);

await mkdir(work);
const write=async(root,file,data)=>{const target=path.join(root,file);await mkdir(path.dirname(target),{recursive:true});await writeFile(target,data);};
const cfg=(root,value)=>write(root,'lume.config.mjs','export default '+JSON.stringify(value,null,2)+';\n');
const command=(root,...args)=>spawnSync(process.execPath,[cli,...args],{cwd:root,encoding:'utf8',timeout:30000});
const good=(root,...args)=>{const r=command(root,...args);assert.equal(r.status,0,r.stderr);return r;};
const bad=(root,...args)=>{const r=command(root,...args);assert.equal(r.status,1,r.stdout+r.stderr);return r.stderr;};
const controls=[];
const expect=(label,fn)=>{assert.throws(fn);controls.push(label);};
for(const [label,pairs] of [
 ['NFC/NFD collision',[['café.md','a.md'],['cafe\u0301.md','b.md']]],
 ['ASCII case collision',[['中文.md','Guide.md'],['另一页.md','guide.md']]],
 ['source case collision',[['A中文.md','a.md'],['a中文.md','b.md']]],
 ['target parent collision',[['中文.md','folder'],['另一页.md','folder/index.md']]],
 ['source traversal',[['../中文.md','a.md']]],
 ['destination traversal',[['中文.md','../a.md']]],
 ['percent literal source',[['中文%2F.md','a.md']]]
])expect(label,()=>validatePairs(pairs));
for(const ref of ['%2Fguide.md','%5cguide.md','%2e%2e/guide.md','%252fguide.md','%E0%A4.md','%00.md','../../guide.md','//host/guide.md','guide.md?q=x','a\\b.md'])
    expect('import '+ref,()=>sourceReference('index.md',ref));
for(const raw of ['/%2fguide.md','/%5cguide.md','/%2e%2e/guide.md','/%252fguide.md','/%E0%A4.md','/%00.md','/../guide.md','//guide.md','/a\\b.md'])
    expect('host '+raw,()=>oldRequest(raw,'/'));
assert.equal(sourceReference('deep/index.md','../中文%20名称.md').file,'中文 名称.md');
assert.equal(oldRequest('/中文%20名称.md','/'),'中文 名称.md');
assert.equal(oldRequest('/名称%2Bplus.md','/'),'名称+plus.md');
const result={sourceCommit:commit,license:'Apache-2.0',inventory:{markdown:markdown.length,nonAscii:nonAscii.length},pins,corrections,controls,mounts:[]};
for(const base of ['/','/manual/']){
    const root=path.join(work,base==='/'?'root':'sub');await mkdir(root);
    const docs=path.join(root,'docs');
    const baseConfig={source:'docs',base,title:'Unicode migration proof',lang:'zh',headingIds:'github',search:true};
    await cfg(root,baseConfig);
    // Actual original source paths, untouched bytes, cannot be rescued by renaming routes.
    for(const [file] of pages)await write(docs,file,bytes.get(file));
    assert.match(bad(root,'check'),/Unsupported filename/);
    assert.match(bad(root,'inspect','docs','--json'),/Unsupported filename/);
    await rm(docs,{recursive:true,force:true});
    await write(docs,'index.md','# Control\n');
    for(const old of ['/中文/','/%E4%B8%AD%E6%96%87/']){
        await cfg(root,{...baseConfig,redirects:{[old]:'/'}});
        assert.match(bad(root,'check'),/redirect/i);
        await cfg(root,{...baseConfig,navigation:[{title:'Control',pages:[{file:'index.md',route:old}]}]});
        assert.match(bad(root,'check'),/Invalid or duplicate navigation page/);
        expect('built-in exporter '+base+old,()=>exactRules({base,provider:'netlify',pages:[{route:'/'}],redirects:{[old]:base}}));
    }
    await cfg(root,baseConfig);
    await write(docs,'guide.md','# Guide\n');
    for(const ref of ['%2fguide.md','%5cguide.md','%2e%2e/guide.md','%252fguide.md','%E0%A4.md','%00.md','../../guide.md','//host/guide.md','guide.md?q=x']){
        await write(docs,'index.md','# Control\n\n[Bad]('+ref+')\n');
        assert.match(bad(root,'check'),/Broken or unsafe URL/);
    }
    await write(docs,'index.md','# Control\n\n[Good](a/../guide.md)\n');good(root,'check');
    await write(docs,'Guide.md','# Collision\n');assert.match(bad(root,'check'),/Output collision/);
    await rm(path.join(docs,'Guide.md'));
    await write(root,'private-control.txt','SYNTHETIC_LOCAL_ONLY');
    await symlink(path.join(root,'private-control.txt'),path.join(docs,'linked.md'));assert.match(bad(root,'check'),/Symlink/);
    await rm(docs,{recursive:true,force:true});
    for(const r of record)await write(docs,r.to,r.converted);
    for(const [from,to] of assets)await write(docs,to,bytes.get(from));
    await cfg(root,baseConfig);good(root,'check');good(root,'build');
    const out=path.join(root,'dist-docs'),manifest=JSON.parse(await readFile(path.join(out,'manifest.json'),'utf8'));
    const routes=new Map(manifest.map(x=>[x.route,x]));
    const route=file=>file==='index.md'?'/':'/'+file.slice(0,-3)+'/';
    const oldRoutes=[];
    const details=record.map(({converted,...r})=>{
        const dest=route(r.to);assert.ok(routes.has(dest));
        const manifestPage=routes.get(dest);
        assert.deepEqual(manifestPage.headings.map(h=>h.text),r.headings.filter(h=>h.depth>1).map(h=>h.text));
        if(r.from!=='support_model.md'){
            const heading=manifestPage.headings.find(h=>/[^\x00-\x7f]/.test(h.id));assert.ok(heading);
            oldRoutes.push({old:r.from,to:dest,fragment:heading.id});
        }
        return {...r,route:dest,ids:manifestPage.headings};
    });
    await write(root,'old-routes.json',JSON.stringify(oldRoutes,null,2)+'\n');
    for(const [from,to] of assets)assert.deepEqual(await readFile(path.join(out,to)),bytes.get(from));
    const snapshot=async()=>Object.fromEntries(await Promise.all((await readdir(out,{recursive:true,withFileTypes:true})).filter(e=>e.isFile()).map(async e=>{const f=path.join(e.parentPath,e.name);return [path.relative(out,f),hash(await readFile(f))];})));
    const before=await snapshot();good(root,'build');assert.deepEqual(await snapshot(),before);
    result.mounts.push({base,pages:details,oldRoutes,outputFiles:Object.keys(before).length,assetHashes:Object.fromEntries(assets.map(([from,to])=>[to,hash(bytes.get(from))]))});
}
console.log(JSON.stringify(result,null,2));
