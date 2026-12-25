// Installed CLI comparison using actual Starlight Markdown and sidebar config, not MDX.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,readdirSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import {visit} from 'unist-util-visit';
import {readFrontmatter} from '../../src/frontmatter.js';
const [old,current]=process.argv.slice(2).map(x=>resolve(x));
assert.ok(old&&current,'Pass old and current installed CLI paths');
const ref='4958a7d78099cb9f0e398e575a2843e138c7efdd';
const sourceUrl=file=>'https://github.com/withastro/starlight/blob/'+ref+'/'+file;
const rawUrl=file=>'https://raw.githubusercontent.com/withastro/starlight/'+ref+'/'+file;
const pins={
 'LICENSE':'385b09dbf084027aa08be278f255975d5fd27406',
 'docs/astro.config.mjs':'a9e4f6b737b78d6ad4cfb06f5b6a4d34846b0d2b',
 'docs/src/content/docs/reference/frontmatter.md':'a85c4f8471d54126db6bb45a0c5d8cce40199f61',
 'docs/src/content/docs/reference/overrides.md':'ef01d0c4f7f5c325e4efff0f1029646198dfb06e',
 'docs/src/content/docs/reference/plugins.md':'be0eed6f951cdec6619c87a714fec6b4459dad65',
 'examples/basics/astro.config.mjs':'69b83b3896073476230d6bf00fbd6a32e2fa8efc',
 'examples/basics/src/content/docs/guides/example.md':'ebd0f3bc762eac0f38ee658b2ded7443248846e7',
 'examples/basics/src/content/docs/reference/example.md':'0224f096ce6c7118e9b3843149f753f6148e636b'
};
function pinned(file){
    const bytes=process.env.LUME_STARLIGHT_ROOT?readFileSync(join(process.env.LUME_STARLIGHT_ROOT,file)):execFileSync('curl',['-fsSL','--max-time','60',rawUrl(file)],{maxBuffer:2*1024*1024});
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),pins[file],file);
    return bytes.toString('utf8');
}
assert.match(pinned('LICENSE'),/MIT License/);
assert.match(pinned('docs/astro.config.mjs'),/autogenerate: \{ directory: 'reference' \}/);
assert.match(pinned('examples/basics/astro.config.mjs'),/autogenerate: \{ directory: 'reference' \}/);
const parser=unified().use(remarkParse).use(remarkGfm);
const code=tree=>{const out=[];visit(tree,'code',n=>out.push([n.lang,n.meta,n.value]));return out;};
const localRoutes=new Set(['/reference/frontmatter/','/reference/overrides/','/reference/plugins/']);
function adapted(file){
    const input=pinned(file),body=readFrontmatter(input,file).body,offset=input.length-body.length;
    const tree=parser.parse(body),edits=[],stats={links:0,blocks:code(tree).length,rawMarkup:0};
    visit(tree,'html',n=>{if(!/^\s*<!--/.test(n.value))stats.rawMarkup++;});
    visit(tree,['link','definition'],n=>{
        if(!n.url?.startsWith('/')||localRoutes.has(n.url.split('#')[0]))return;
        // The selected articles are not the whole site. Preserve the real
        // upstream public route and fragment for pages outside this fixture.
        const start=n.position.start.offset+offset,end=n.position.end.offset+offset;
        const at=input.slice(start,end).lastIndexOf(n.url);assert.ok(at>=0,n.url);
        edits.push([start+at,start+at+n.url.length,'https://starlight.astro.build'+n.url]);stats.links++;
    });
    let source=input;for(const [start,end,value] of edits.sort((a,b)=>b[0]-a[0]))source=source.slice(0,start)+value+source.slice(end);
    source+='\n\n---\n\n[Source]('+sourceUrl(file)+') · [MIT license]('+sourceUrl('LICENSE')+')\n';
    assert.deepEqual(code(parser.parse(readFrontmatter(source,file).body)),code(tree),file);
    return {source,stats};
}
const snapshot=(dir,prefix='')=>Object.fromEntries(readdirSync(dir,{withFileTypes:true}).flatMap(x=>x.isDirectory()?Object.entries(snapshot(join(dir,x.name),prefix+x.name+'/')):[[prefix+x.name,createHash('sha256').update(readFileSync(join(dir,x.name))).digest('hex')]]));
const run=(cli,root,cmd)=>spawnSync(process.execPath,[cli,cmd],{cwd:root,encoding:'utf8',timeout:30000});
const build=(cli,root)=>{for(const cmd of ['check','build']){const r=run(cli,root,cmd);assert.equal(r.status,0,r.stderr);}};
const configure=(root,base,navigation)=>writeFileSync(join(root,'lume.config.mjs'),'export default '+JSON.stringify({base,frontmatter:true,headingIds:'github',search:'body',navigation}));
const start={title:'Start',pages:[{file:'index.md'}]};
const auto={title:'Reference',directory:'reference'};
const manual=files=>({title:'Reference',pages:files.map(file=>({file:'reference/'+file+'.md'}))});
const records=[];
const root=mkdtempSync(join(tmpdir(),'lume-directory-adopter-'));
try{
 const docs=join(root,'docs');mkdirSync(join(docs,'reference'),{recursive:true});
 writeFileSync(join(docs,'index.md'),'# Reference sample\n\nSelected Markdown from the Starlight reference.\n');
 const evidence=[];
 for(const name of ['frontmatter','overrides']){
    const f='docs/src/content/docs/reference/'+name+'.md',data=adapted(f);
    writeFileSync(join(docs,'reference',name+'.md'),data.source);evidence.push({name,...data.stats});
 }
 for(const base of ['/','/project/']){
    configure(root,base,[start,manual(['frontmatter','overrides'])]);build(old,root);
    const before=snapshot(join(root,'dist-docs'));
    configure(root,base,[start,auto]);build(current,root);
    assert.deepEqual(snapshot(join(root,'dist-docs')),before);
    const configBytes=readFileSync(join(root,'lume.config.mjs'));
    // A third real chapter arrives. The new config stays exactly the same.
    const f='docs/src/content/docs/reference/plugins.md',data=adapted(f);
    writeFileSync(join(docs,'reference/plugins.md'),data.source);build(current,root);
    assert.deepEqual(readFileSync(join(root,'lume.config.mjs')),configBytes);
    const after=snapshot(join(root,'dist-docs'));
    assert.match(readFileSync(join(root,'dist-docs/reference/plugins/index.html'),'utf8'),/<a href="[^"]*reference\/plugins\/" aria-current="page">Plugins Reference/);
    configure(root,base,[start,manual(['frontmatter','overrides'])]);
    const missing=run(old,root,'check');assert.notEqual(missing.status,0);assert.match(missing.stderr,/Markdown file missing from navigation: reference\/plugins.md/);
    assert.deepEqual(snapshot(join(root,'dist-docs')),after);
    configure(root,base,[start,manual(['frontmatter','overrides','plugins'])]);build(old,root);
    assert.deepEqual(snapshot(join(root,'dist-docs')),after);
    records.push({fixture:'reference',base,initialFiles:Object.keys(before).length,expandedFiles:Object.keys(after).length,identical:true,newPageWithoutConfigEdit:true,sourcePages:[...evidence,{name:'plugins',...data.stats}]});
    rmSync(join(docs,'reference/plugins.md'));
 }
 // Separate real starter, whose own configuration mixes explicit guide and automatic reference.
 rmSync(docs,{recursive:true});mkdirSync(join(docs,'reference'),{recursive:true});mkdirSync(join(docs,'guides'));
 writeFileSync(join(docs,'index.md'),'# Starter sample\n');
 for(const group of ['guides','reference']){
    const data=adapted('examples/basics/src/content/docs/'+group+'/example.md');
    writeFileSync(join(docs,group,'example.md'),data.source);
 }
 const guide={title:'Guides',pages:[{file:'guides/example.md',title:'Example Guide'}]};
 for(const base of ['/','/project/']){
    configure(root,base,[start,guide,manual(['example'])]);build(old,root);
    const before=snapshot(join(root,'dist-docs'));
    configure(root,base,[start,guide,auto]);build(current,root);
    assert.deepEqual(snapshot(join(root,'dist-docs')),before);
    records.push({fixture:'starter',base,files:Object.keys(before).length,identical:true});
 }
 console.log(JSON.stringify({ref,records},null,2));
}finally{rmSync(root,{recursive:true,force:true});}
