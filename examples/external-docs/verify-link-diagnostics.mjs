// Installed old/new diagnostic comparison. Use disposable, separately
// imported Lume.js and Lume SSR fixtures, plus pinned Rust Book source files.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {spawnSync,spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {createHash} from 'node:crypto';
const [old,next,corpus,ssr,rust,own]=process.argv.slice(2).map(p=>resolve(p));
const hash=b=>createHash('sha256').update(b).digest('hex');
const cli=(binary,dir,command,env={})=>spawnSync(process.execPath,[binary,...command.split(' ')],{cwd:dir,env:{...process.env,...env},encoding:'utf8',maxBuffer:8*1024*1024});
const version=(binary,dir)=>cli(binary,dir,'--version').stdout.trim();
assert.equal(version(old,corpus),'0.31.0');assert.equal(version(next,corpus),'0.31.1');
const inventory=async dir=>{
    const root=join(dir,'dist-docs');
    return Object.fromEntries(await Promise.all((await fs.readdir(root,{recursive:true,withFileTypes:true})).filter(e=>e.isFile()).map(async e=>{
        const full=join(e.parentPath,e.name);return [full.slice(root.length+1),hash(await fs.readFile(full))];
    })));
};
const results={parity:[],faults:[]};
async function valid(dir,base,env={}){
    const a=cli(old,dir,'build',env);assert.equal(a.status,0,a.stderr);
    const before=await inventory(dir);
    const b=cli(next,dir,'build',env);assert.equal(b.status,0,b.stderr);
    assert.deepEqual(await inventory(dir),before);
    results.parity.push({fixture:dir.split('/').at(-1),base,files:Object.keys(before).length});
    return before;
}
async function fault(dir,sourceFile,sourceLink,replaceLink,usage,expectedLocation,baselineLocation,previous,base){
    const file=join(dir,sourceFile),before=await fs.readFile(file,'utf8');
    // Compute independent line and column from the original literal usage,
    // even if the fault is injected in a reference definition elsewhere.
    assert.equal(before.split(sourceLink).length,2,'Expected a single exact source link');
    const start=before.indexOf(usage);assert(start>=0);
    const line=before.slice(0,start).split('\n').length,col=start-before.lastIndexOf('\n',start-1);
    assert.equal(expectedLocation.split(':').at(-2),String(line));
    assert.equal(expectedLocation.split(':').at(-1),String(col));
    try{
        await fs.writeFile(file,before.replace(sourceLink,replaceLink));
        const checks=[];
        for(const command of ['check','build']){
            const a=cli(old,dir,command),b=cli(next,dir,command);
            assert.equal(a.status,1,a.stderr);assert.equal(b.status,1,b.stderr);
            const oldError=a.stderr.trim().split('\n').find(l=>l.startsWith('Broken or unsafe URL'));
            const newError=b.stderr.trim().split('\n').find(l=>l.startsWith('Broken or unsafe URL'));
            assert(oldError?.startsWith('Broken or unsafe URL in '+baselineLocation+': '),oldError);
            assert(newError?.startsWith('Broken or unsafe URL in '+expectedLocation+': '),newError);
            assert(newError.endsWith('(heading fragment not found in target page)'),newError);
            assert.deepEqual(await inventory(dir),previous);
            checks.push({command,oldError,newError});
        }
        results.faults.push({fixture:dir.split('/').at(-1),base,sourceFile,line,col,checks});
    }finally{await fs.writeFile(file,before)}
}
async function configured(dir,bases,run){
    const file=join(dir,'lume.config.mjs'),original=await fs.readFile(file,'utf8');
    try{for(const base of bases){
        // The frozen import scripts emit JSON-shaped ESM configuration.
        const updated=original.replace(/"base": "[^"]+"/,'"base": "'+base+'"');
        await fs.writeFile(file,updated);await run(base);
    }}finally{await fs.writeFile(file,original)}
}
await configured(corpus,['/','/lume-js/'],async base=>{
    const previous=await valid(corpus,base);
    assert.equal(Object.keys(previous).length,459);
    for(const [folder,label,line] of [['latest','2.8.0 (latest)',43],['2.6','2.6.2',41]]){
        const file='content/'+folder+'/docs/api/addons/repeat.md';
        const body=await fs.readFile(join(corpus,file),'utf8'),usage='[why both](../../design/design-decisions.md#why-check-both-reference-and-index-for-update-skip)';
        const col=body.split('\n')[line-1].indexOf(usage)+1;assert(col>0);
        await fault(corpus,file,usage,usage.replace('update-skip','update-skip-probe-missing'),usage,label+' docs/api/addons/repeat.md:'+line+':'+col,label+' docs/api/addons/repeat.md',previous,base);
    }
});
await configured(ssr,['/','/lume-ssr/'],async base=>{
    const previous=await valid(ssr,base);
    const file='docs/docs/api-reference.md',body=await fs.readFile(join(ssr,file),'utf8'),usage='[`progressive` and `nonce`](#stream-policy)';
    const line=body.slice(0,body.indexOf(usage)).split('\n').length,col=body.split('\n')[line-1].indexOf(usage)+1;assert.equal(line,403);
    await fault(ssr,file,usage,usage.replace('#stream-policy','#stream-policy-probe-missing'),usage,'docs/api-reference.md:'+line+':'+col,'docs/api-reference.md',previous,base);
});
// External independent authored reference-link usage at line 88, definition
// at line 212. Keep all source line positions except adapting the three
// destination spellings for static Markdown. Licenses and sources are pinned.
const rustCommit='0dc9b6b273e51160f839868c1b8287a4e4221cec';
async function readBlob(file,expected){
    const bytes=await fs.readFile(join(rust,file));
    const sha=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
    assert.equal(sha,expected);return bytes.toString('utf8');
}
const hello=await readBlob('ch01-02-hello-world.md','a70b2db6d39201822c1e77379dca127d19e446d2');
const installation=await readBlob('ch01-01-installation.md','a9e03f534aec9791f6b8200068376fa5678a576c');
const mit=await readBlob('LICENSE-MIT','25597d5838fa4cd7ff5c3c2bb1d1b4c3731eda7f');
const apache=await readBlob('LICENSE-APACHE','38634daab005dcffd47d8a68bd958c809fe2b59a');
await fs.mkdir(join(rust,'docs'),{recursive:true});
const pinned='https://github.com/rust-lang/book/blob/'+rustCommit+'/src/';
const adapted=hello.replace('ch01-01-installation.html#troubleshooting','ch01-01-installation.md#troubleshooting')
    .replace('appendix-04-useful-development-tools.html',pinned+'appendix-04-useful-development-tools.md')
    .replace('ch20-05-macros.html',pinned+'ch20-05-macros.md');
await fs.writeFile(join(rust,'docs/index.md'),adapted+'\n\nSource: [The Rust Programming Language]('+pinned+'ch01-02-hello-world.md). [MIT License](LICENSE-MIT.txt) and [Apache License](LICENSE-APACHE.txt).\n');
await fs.writeFile(join(rust,'docs/ch01-01-installation.md'),installation);
await fs.writeFile(join(rust,'docs/LICENSE-MIT.txt'),mit);await fs.writeFile(join(rust,'docs/LICENSE-APACHE.txt'),apache);
for(const base of ['/','/book/'])for(const headingIds of ['safe','github']){
    await fs.writeFile(join(rust,'lume.config.mjs'),'export default '+JSON.stringify({base,headingIds})+'\n');
    const previous=await valid(rust,base);
    const reference='ch01-01-installation.md#troubleshooting',usage='[“Troubleshooting”][troubleshooting]';
    await fault(rust,'docs/index.md',reference,reference+'-probe-missing',usage,'index.md:88:1','index.md',previous,base);
    // inspect deliberately cannot resolve heading fragments.
    await fs.writeFile(join(rust,'docs/index.md'),(await fs.readFile(join(rust,'docs/index.md'),'utf8')).replace(reference,reference+'-probe-missing'));
    try{
        const i=cli(next,rust,'inspect docs --json');assert.equal(i.status,0,i.stderr);
        const findings=JSON.parse(i.stdout).files.find(f=>f.path==='index.md').findings;
        assert(!findings.some(f=>f.line===88||f.code==='missing-source-reference'));
    }finally{await fs.writeFile(join(rust,'docs/index.md'),(await fs.readFile(join(rust,'docs/index.md'),'utf8')).replace(reference+'-probe-missing',reference))}
}
// Actual watched preview retains the last valid output and surfaces the same
// reference usage position. Restore the copy and see the rebuild recover.
async function watchProbe(){
    const reserved=createServer();await new Promise(r=>reserved.listen(0,'127.0.0.1',r));
    const port=reserved.address().port;await new Promise(r=>reserved.close(r));
    const file=join(rust,'docs/index.md'),original=await fs.readFile(file,'utf8');
    const child=spawn(process.execPath,[next,'preview',String(port),'--watch'],{cwd:rust,stdio:['ignore','pipe','pipe']});
    let stdout='',stderr='';child.stdout.on('data',x=>stdout+=String(x));child.stderr.on('data',x=>stderr+=String(x));
    const waitFor=async predicate=>{
        const stop=Date.now()+15000;
        while(!predicate()){
            if(child.exitCode!==null||Date.now()>stop)throw Error('Watch probe timed out/exited: '+stderr);
            await new Promise(r=>setTimeout(r,50));
        }
    };
    try{
        await waitFor(()=>stdout.includes('Preview:'));
        const url='http://127.0.0.1:'+port+'/book/';
        const get=async()=>{const response=await fetch(url);assert.equal(response.status,200);return hash(Buffer.from(await response.arrayBuffer()))};
        const prior=await get();
        await fs.writeFile(file,original.replace('ch01-01-installation.md#troubleshooting','ch01-01-installation.md#troubleshooting-watch-probe'));
        await waitFor(()=>stderr.includes('Preview rebuild failed: Broken or unsafe URL in index.md:88:1:'));
        assert.equal(await get(),prior);
        await fs.writeFile(file,original);
        await waitFor(()=>(stdout.match(/Preview rebuilt:/g)??[]).length>=2);
        assert.equal(await get(),prior);
        results.watch={error:stderr.trim(),previousBodyPreserved:true,recovered:true};
    } finally {
        await fs.writeFile(file,original);
        if(child.exitCode===null)await new Promise(r=>{child.once('exit',r);child.kill()});
    }
}
await watchProbe();
for(const base of ['/','/lume-docs/'])await valid(own,base,{LUME_DOCS_BASE:base});
console.log(JSON.stringify(results,null,2));
