// Compare real, pinned Markdown alerts before/after in installed packages.
// Only the selected pages/license files are downloaded. No upstream code runs.
import assert from 'node:assert/strict';
import {execFileSync,spawn,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,readFile,writeFile,readdir,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import {visit} from 'unist-util-visit';
import {readFrontmatter} from '../../src/frontmatter.js';

const current=process.env.LUME_INSTALLED_CLI??fileURLToPath(new URL('../../src/cli.js',import.meta.url));
const baseline=process.env.LUME_BASELINE_CLI;
assert.ok(baseline,'Set LUME_BASELINE_CLI to the installed 0.21.0 CLI');
const sources=[
    {repo:'coder/coder',ref:'f9b64ee6a824bb7fd7d986f081e340ba7df1e52b',
        licenses:[['LICENSE','0ad25db4bd1d86c452db3f9602ccdbe172438f52',/GNU AFFERO GENERAL PUBLIC LICENSE/]],
        pages:[
            ['docs/reference/feature-stages.md','f73b91b2fb63d8c05b6713226162d9f7d9936e45',1],
            ['docs/admin/users/idp-sync.md','938409eeba160c8eb78d5bd4f878682b979c45cd',5]
        ]},
    {repo:'MicrosoftDocs/PowerShell-Docs',ref:'7fc681d1cd5cfb1a3129621e5be5d53fcee80f66',
        licenses:[['LICENSE.md','94574aed04248524d851614509a28acc7c886a61',/Attribution 4\.0 International/],['LICENSE-CODE.md','c2b3b06c9ed273f1a5ed177c71e571ae410f1ecc',/MIT License/]],
        pages:[
            ['reference/docs-conceptual/developer/module/installing-a-powershell-module.md','d9b36674daf1500c936e6a570a6174dcc2efba7f',1],
            ['reference/7.4/Microsoft.PowerShell.Management/Start-Process.md','c91c1a1a1134b9f5fa01c5574a92b09ca86ad83e',3]
        ]}
];
const parser=unified().use(remarkParse).use(remarkGfm);
const route=file=>'/'+file.replace(/\.md$/,'')+'/';
const digest=(bytes,alg='sha256')=>createHash(alg).update(bytes).digest('hex');
async function pinned(spec,file,sha){
    const bytes=process.env.LUME_UPSTREAM_ROOT
        ?await readFile(path.join(process.env.LUME_UPSTREAM_ROOT,spec.repo,file))
        :execFileSync('curl',['-fsSL','--max-time','60',`https://raw.githubusercontent.com/${spec.repo}/${spec.ref}/${file}`],{maxBuffer:2*1024*1024});
    assert.equal(createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'),sha,file);
    return bytes.toString('utf8');
}
async function put(root,file,text){
    const full=path.join(root,file);
    await mkdir(path.dirname(full),{recursive:true});
    await writeFile(full,text);
}
function run(cli,root,...args){
    const r=spawnSync(process.execPath,[cli,...args],{cwd:root,encoding:'utf8',timeout:30000});
    assert.ifError(r.error);assert.equal(r.status,0,r.stderr);
    return r.stdout.trim();
}
function adapt(spec,file,input){
    // Only link/image targets are adapted; actual alert syntax, body and
    // code are kept. Relative pages outside the selected corpus are explicit
    // pinned source links, not invented local destinations. External targets
    // are not independently fetched.
    const {body,title}=readFrontmatter(input,file),shift=input.length-body.length;
    const tree=parser.parse(body),edits=[];
    const stats={local:0,outbound:0,images:0,rawMarkup:0,code:0};
    visit(tree,'code',()=>{stats.code++;});
    visit(tree,'html',node=>{if(!/^\s*<!--/.test(node.value))stats.rawMarkup++;});
    const target=url=>{
        if(url.startsWith('/')){
            stats.outbound++;
            return (spec.repo.startsWith('MicrosoftDocs/')?'https://learn.microsoft.com':'https://coder.com')+url;
        }
        const dest=new URL(url,'https://source.invalid/'+file);
        assert.equal(dest.origin,'https://source.invalid');
        const name=decodeURIComponent(dest.pathname.slice(1));
        if(spec.pages.some(([f])=>f===name)){stats.local++;return '/'+name+dest.hash;}
        stats.outbound++;
        return `https://github.com/${spec.repo}/blob/${spec.ref}/${name}${dest.hash}`;
    };
    visit(tree,['link','definition','image'],node=>{
        const {url,position}=node;
        if(!url||url.startsWith('#')||/^[a-z][a-z\d+.-]*:/i.test(url))return;
        const {start,end}=position;
        if(node.type==='image'){
            stats.images++;
            edits.push({start:shift+start.offset,end:shift+end.offset,text:`[${node.alt.replace(/[\[\]\\]/g,'\\$&')} (upstream image)](${target(url)})`});
            return;
        }
        const at=body.slice(start.offset,end.offset).lastIndexOf(url);
        assert.ok(at>=0,`destination position in ${file}: ${url}`);
        edits.push({start:shift+start.offset+at,end:shift+start.offset+at+url.length,text:target(url)});
    });
    let text=input;
    for(const e of edits.sort((a,b)=>b.start-a.start))text=text.slice(0,e.start)+e.text+text.slice(e.end);
    const adaptedTree=parser.parse(readFrontmatter(text,file).body);
    const originalCode=[],adaptedCode=[];
    visit(tree,'code',n=>originalCode.push([n.lang,n.meta,n.value]));
    visit(adaptedTree,'code',n=>adaptedCode.push([n.lang,n.meta,n.value]));
    assert.deepEqual(adaptedCode,originalCode,file+' code changed');
    return {text,title,stats};
}
async function snapshot(dir,prefix=''){
    const result={};
    for(const entry of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
        const full=path.join(dir,entry.name);
        if(entry.isDirectory())Object.assign(result,await snapshot(full,prefix+entry.name+'/'));
        else result[prefix+entry.name]=digest(await readFile(full));
    }
    return result;
}
async function freePort(){
    const server=createServer();
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
    const port=server.address().port;
    await new Promise(resolve=>server.close(resolve));
    return port;
}
async function preview(project,base,pages){
    const port=await freePort(),child=spawn(process.execPath,[current,'preview',String(port)],{cwd:project,stdio:['ignore','pipe','pipe']});
    let log='';child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
    try{
        const origin=`http://127.0.0.1:${port}${base.slice(0,-1)}`;
        const first=origin+route(pages[0][0]);
        const deadline=Date.now()+5000;
        for(;;){
            if(child.exitCode!==null)throw Error(log);
            try{const r=await fetch(first);if(r.ok)break;}catch{}
            if(Date.now()>deadline)throw Error('preview timeout: '+log);
            await new Promise(r=>setTimeout(r,50));
        }
        for(const [file] of pages){
            const url=origin+route(file);
            const result=await fetch(url);
            assert.equal(result.status,200);
            assert.equal(digest(Buffer.from(await result.arrayBuffer())),digest(await readFile(path.join(project,'dist-docs',route(file).slice(1),'index.html'))));
            const head=await fetch(url,{method:'HEAD'});assert.equal(head.status,200);assert.match(head.headers.get('content-type'),/text\/html/);
        }
        const css=await fetch(origin+'/_lume/site.css');assert.equal(css.status,200);assert.match(await css.text(),/\.lume-callout\{/);
        assert.equal((await fetch(origin+'/missing/')).status,404);
    }finally{child.kill();if(child.exitCode===null&&child.signalCode===null)await new Promise(r=>child.once('exit',r));}
}
const root=await mkdtemp(path.join(os.tmpdir(),'lume-alerts-'));
try{
    assert.equal(run(baseline,root,'--version'),'0.21.0');
    console.log('candidate version',run(current,root,'--version'));
    for(const spec of sources){
        for(const [file,sha,expected] of spec.licenses)assert.match(await pinned(spec,file,sha),expected);
        const project=path.join(root,spec.repo.replace('/','-'));
        const pages=[];
        for(const [file,sha,count] of spec.pages){
            const original=await pinned(spec,file,sha),adapted=adapt(spec,file,original);
            pages.push({file,count,...adapted});
            await put(project,'docs/'+file,adapted.text);
        }
        for(const base of ['/','/test/']){
            const config={base,frontmatter:true,headingIds:'github',search:'body',entry:route(spec.pages[0][0]),
                navigation:[{title:'Selected pages',pages:spec.pages.map(([file])=>({file}))}]};
            const settings=async extra=>put(project,'lume.config.mjs','export default '+JSON.stringify({...config,...extra})+';\n');
            await settings({});
            run(baseline,project,'check');run(baseline,project,'build');
            const out=path.join(project,'dist-docs');
            const before=await snapshot(out);
            const read=file=>readFile(path.join(out,route(file).slice(1),'index.html'),'utf8');
            const htmlBefore=new Map(await Promise.all(pages.map(async p=>[p.file,await read(p.file)])));
            await settings({callouts:false});
            run(current,project,'check');run(current,project,'build');
            assert.deepEqual(await snapshot(out),before,'disabled output changed');
            await settings({callouts:true});run(current,project,'check');run(current,project,'build');
            const after=await snapshot(out);
            assert.deepEqual(Object.keys(after),Object.keys(before));
            let alerts=0,literal=0,headings=0,code=0;
            for(const p of pages){
                const old=htmlBefore.get(p.file),html=await read(p.file);
                const blocks=[...html.matchAll(/<aside class="lume-callout lume-callout-([a-z]+)" role="note">([\s\S]*?)<\/aside>/g)];
                assert.equal(blocks.length,p.count,p.file);
                alerts+=blocks.length;
                // Replace only alert wrappers/labels with their old markup:
                // all remaining rendered page data, links, headings, code
                // and layout must already be byte-identical.
                const originals=[...old.matchAll(/<blockquote>([\s\S]*?)<\/blockquote>/g)].filter(([,value])=>/^\s*<p>\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/.test(value));
                literal+=originals.length-blocks.length;
                const matches=[];
                for(const block of blocks){
                    const candidateBody=block[2].replace(/^\s*<p><strong>(?:Note|Tip|Important|Warning|Caution)<\/strong><\/p>\s*/,'').trim();
                    const index=originals.findIndex(([,value])=>value.replace(/^\s*<p>\[![A-Z]+\]<\/p>\s*/,'').replace(/^\s*<p>\[![A-Z]+\]\r?\n/,'<p>').trim()===candidateBody);
                    assert.ok(index>=0,p.file+' alert body did not match the old blockquote');
                    matches.push(originals.splice(index,1)[0][0]);
                }
                // Unmatched old alerts (such as list-nested markers in the
                // Microsoft guide) must remain exactly literal.
                const restored=html.replace(/<aside class="lume-callout lume-callout-[a-z]+" role="note">[\s\S]*?<\/aside>/g,()=>matches.shift());
                assert.equal(restored,old,p.file+' content outside alert changed');
                assert.equal((html.match(/<pre tabindex="0">/g)||[]).length,p.stats.code,p.file+' code count');
                code+=p.stats.code;
                headings+=(html.match(/<h[2-6]\b/g)||[]).length;
                assert.doesNotMatch(html,/<script\b|role="alert"/);
            }
            assert.equal(after['manifest.json'],before['manifest.json']);
            await preview(project,base,spec.pages);
            const totals=pages.reduce((a,p)=>({local:a.local+p.stats.local,outbound:a.outbound+p.stats.outbound,images:a.images+p.stats.images,rawMarkup:a.rawMarkup+p.stats.rawMarkup}),{local:0,outbound:0,images:0,rawMarkup:0});
            console.log(spec.repo,base,{pages:pages.length,alerts,literal,headings,code,outputFiles:Object.keys(before).length,defaultFilesExact:true,...totals});
        }
    }
}finally{await rm(root,{recursive:true,force:true});}
