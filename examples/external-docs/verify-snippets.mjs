// Actual VitePress file/region imports, adapted to plain fenced Markdown.
import assert from 'node:assert/strict';
import {execFileSync,spawn,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,readdirSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from 'node:net';
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import {visit} from 'unist-util-visit';

const [old,current]=process.argv.slice(2).map(x=>resolve(x));
assert.ok(old&&current,'Pass two installed CLI paths');
const ref='82705dd4c47e349ca05fab497283b5fa618f43b7';
const pins={
    'LICENSE':'93a897153237ffe428d1b9ad5660a22e9e0b9ca9',
    'docs/en/guide/markdown.md':'860b98652174231d9e445a2e01deb84f22f6d046',
    'docs/en/reference/default-theme-search.md':'653871f3f8d1839fda8f2068d7331cc7853b7287',
    'docs/snippets/snippet-with-region.js':'9c7faaebca191a9be9575141f8fe28e6448b9d41',
    'docs/snippets/snippet.js':'575039d1ec15299c9978737a19e5d25dd6eb8689',
    'docs/snippets/algolia-i18n.ts':'0dfa5107e86743a54ae27354cdc35b49d01e0b37',
    'docs/snippets/algolia-crawler.js':'054afa56c841b823ac21a38a98ccf0e8226691f3'
};
const url=file=>'https://github.com/vuejs/vitepress/blob/'+ref+'/'+file;
function pinned(file){
    const bytes=process.env.LUME_VITEPRESS_ROOT?readFileSync(join(process.env.LUME_VITEPRESS_ROOT,file)):execFileSync('curl',['-fsSL','--max-time','60','https://raw.githubusercontent.com/vuejs/vitepress/'+ref+'/'+file],{maxBuffer:2*1024*1024});
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),pins[file],file);
    return bytes.toString('utf8');
}
assert.match(pinned('LICENSE'),/MIT License/);
const guide='docs/en/guide/markdown.md',reference='docs/en/reference/default-theme-search.md';
const section=(text,start,end)=>{
    const left=text.indexOf(start),right=end===undefined?text.length:text.indexOf(end,left+start.length);
    assert.ok(left>=0&&right>left,start);return text.slice(left,right);
};
const originalGuide=pinned(guide),originalReference=pinned(reference);
const guideText=section(originalGuide,'## Import Code Snippets','::: tip')+'\n'+section(originalGuide,'You can also use a [VS Code region]','If a file contains multiple regions');
const referenceText=section(originalReference,'### i18n {#algolia-search-i18n}','### Algolia Ask AI Support')+'\n'+section(originalReference,'### Crawler Config');
const docs={
    'guide.md':'# Source snippet guide\n\n'+guideText.replace('](#line-highlighting-in-code-blocks)','](https://vitepress.dev/guide/markdown#line-highlighting-in-code-blocks)')+'\n\n[Source]('+url(guide)+') · [MIT license]('+url('LICENSE')+')\n',
    'reference.md':'# Search configuration snippets\n\n'+referenceText.replace('### i18n {#algolia-search-i18n}','## i18n').replace('### Crawler Config','## Crawler Config')+'\n\n[Source]('+url(reference)+') · [MIT license]('+url('LICENSE')+')\n'
};
const snippets={
    example:'examples/snippet.js',
    'region-file':'examples/snippet-with-region.js',
    region:{file:'examples/snippet-with-region.js',region:'snippet'},
    'algolia-i18n':'examples/algolia-i18n.ts',
    'algolia-crawler':'examples/algolia-crawler.js'
};
const mapping={
    'snippet.js':['example','js'],
    'snippet-with-region.js':['region-file','js'],
    'snippet-with-region.js#snippet':['region','js'],
    'algolia-i18n.ts':['algolia-i18n','ts'],
    'algolia-crawler.js':['algolia-crawler','js']
};
const sourceFiles=['snippet.js','snippet-with-region.js','algolia-i18n.ts','algolia-crawler.js'];
const parser=unified().use(remarkParse);
const root=mkdtempSync(join(tmpdir(),'lume-source-snippets-'));
const normalized=text=>text.replace(/\r\n?/g,'\n').replace(/\n$/,'');
function literal(id,lang){
    const spec=snippets[id],file=typeof spec==='string'?spec:spec.file;
    let value=normalized(readFileSync(join(root,file),'utf8'));
    if(id==='region'){ // independent extraction of this exact pinned source convention
        const lines=value.split('\n'),start=lines.indexOf('// #region snippet'),end=lines.indexOf('// #endregion snippet');
        assert.ok(start>=0&&end>start);value=lines.slice(start+1,end).join('\n');
    }
    const fence='~'.repeat(Math.max(3,...[...value.matchAll(/~+/g)].map(m=>m[0].length+1)));
    return fence+lang+'\n'+value+'\n'+fence;
}
function pages(mode){
    let count=0;
    for(const [file,text] of Object.entries(docs)){
        const edits=[];
        visit(parser.parse(text),'paragraph',node=>{
            const start=node.position.start.offset,end=node.position.end.offset,line=text.slice(start,end);
            if(!line.startsWith('<<< '))return;
            const key=/^<<< @\/snippets\/([^\s{]+)(?:\{[^}]+\})?$/.exec(line)?.[1];
            assert.ok(mapping[key],line);const [id,lang]=mapping[key];count++;
            edits.push([start,end,mode==='linked'?'~~~'+lang+' snippet='+id+'\n~~~':literal(id,lang)]);
        });
        let result=text;for(const [start,end,value] of edits.sort((a,b)=>b[0]-a[0]))result=result.slice(0,start)+value+result.slice(end);
        writeFileSync(join(root,'docs',file),result);
    }
    assert.equal(count,6,'Only the six actual import paragraphs are adapted');
}
const snapshot=(dir,prefix='')=>Object.fromEntries(readdirSync(dir,{withFileTypes:true}).flatMap(x=>x.isDirectory()?Object.entries(snapshot(join(dir,x.name),prefix+x.name+'/')):[[prefix+x.name,createHash('sha256').update(readFileSync(join(dir,x.name))).digest('hex')]]));
const build=cli=>{for(const cmd of ['check','build']){const r=spawnSync(process.execPath,[cli,cmd],{cwd:root,encoding:'utf8',timeout:30000});assert.equal(r.status,0,r.stderr);}};
const configure=(base,linked)=>writeFileSync(join(root,'lume.config.mjs'),'export default '+JSON.stringify({base,search:'body',...(linked?{snippets}:{})}));
const out=join(root,'dist-docs'),regionFile=join(root,'examples/snippet-with-region.js');
async function watchEdit(base,edited){
    const sock=createServer();await new Promise((res,rej)=>{sock.once('error',rej);sock.listen(0,'127.0.0.1',res);});
    const port=sock.address().port;await new Promise(res=>sock.close(res));
    const child=spawn(process.execPath,[current,'preview','--watch',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
    let logs='';child.stdout.on('data',d=>logs+=d);child.stderr.on('data',d=>logs+=d);
    const address='http://127.0.0.1:'+port+base;
    async function until(predicate){
        const end=Date.now()+15000;
        while(Date.now()<end){if(predicate())return;await new Promise(r=>setTimeout(r,100));}
        throw Error('watch timed out: '+logs);
    }
    async function get(){const r=await fetch(address+'guide/');assert.equal(r.status,200);const text=await r.text();assert.equal(text,readFileSync(join(out,'guide/index.html'),'utf8'));return text;}
    try{
        await until(()=>logs.includes('Preview: '+address));
        const before=await get();assert.doesNotMatch(before,/return 42/);
        writeFileSync(regionFile,edited);
        await until(()=>logs.match(/Preview rebuilt/g)?.length===2);
        const changed=await get();assert.equal((changed.match(/return 42/g)??[]).length,2);
        rmSync(regionFile);
        await until(()=>logs.includes('Preview rebuild failed'));assert.equal(await get(),changed);
        writeFileSync(regionFile,edited);await until(()=>logs.match(/Preview rebuilt/g)?.length===3);
        assert.equal(await get(),changed);
        assert.equal((await fetch(address+'guide/',{method:'HEAD'})).status,200);
        assert.equal((await fetch(address+'examples/snippet-with-region.js')).status,404);
    }finally{if(child.exitCode===null&&child.signalCode===null){const done=new Promise(res=>child.once('exit',res));child.kill();await done;}}
}
const evidence=[];
try{
    mkdirSync(join(root,'docs'));mkdirSync(join(root,'examples'));
    writeFileSync(join(root,'docs/index.md'),'# Code examples\n\n[Guide](guide.md) · [Reference](reference.md)\n');
    for(const file of sourceFiles)writeFileSync(join(root,'examples',file),pinned('docs/snippets/'+file));
    const original=readFileSync(regionFile,'utf8'),edited=original.replace('  // ..','  return 42 // local fixture edit');
    assert.notEqual(edited,original);
    for(const base of ['/','/project/']){
        writeFileSync(regionFile,original);pages('literal');configure(base,false);build(old);
        const baseline=snapshot(out);build(current);assert.deepEqual(snapshot(out),baseline);
        pages('linked');configure(base,true);build(current);assert.deepEqual(snapshot(out),baseline);
        const configAndDocs=['lume.config.mjs','docs/index.md','docs/guide.md','docs/reference.md'].map(f=>readFileSync(join(root,f)));
        await watchEdit(base,edited);
        assert.deepEqual(['lume.config.mjs','docs/index.md','docs/guide.md','docs/reference.md'].map(f=>readFileSync(join(root,f))),configAndDocs);
        const after=snapshot(out),changed=Object.keys(after).filter(k=>after[k]!==baseline[k]);assert.deepEqual(changed,['guide/index.html']);
        pages('literal');configure(base,false);build(old);assert.deepEqual(snapshot(out),after);
        evidence.push({base,files:Object.keys(baseline).length,linkedEqualsLiteral:true,defaultExact:true,actualImports:6,distinctFiles:4,changedAfterSourceEdit:changed,watchedRecovery:true,sourceWasNotServed:true});
    }
    console.log(JSON.stringify({ref,evidence},null,2));
}finally{rmSync(root,{recursive:true,force:true});}
