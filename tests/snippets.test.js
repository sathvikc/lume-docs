import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,readdir,rm,symlink} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {fileURLToPath} from 'node:url';
import {build,check} from '../src/index.js';

const fence=(id,lang='text')=>'\x60\x60\x60'+lang+' snippet='+id+'\n\x60\x60\x60';
const literal=(value,lang='text')=>'~~~~'+lang+'\n'+value+'\n~~~~';
async function fixture(t){
    const root=await mkdtemp(join(tmpdir(),'lume-snippets-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    const write=async(file,body)=>{const full=join(root,file);await mkdir(dirname(full),{recursive:true});await writeFile(full,body);};
    const read=file=>readFile(join(root,'dist-docs',file),'utf8');
    const snapshot=async(dir=join(root,'dist-docs'),prefix='')=>{
        const files={};for(const entry of await readdir(dir,{withFileTypes:true})){
            if(entry.isDirectory())Object.assign(files,await snapshot(join(dir,entry.name),prefix+entry.name+'/'));
            else files[prefix+entry.name]=await readFile(join(dir,entry.name));
        }return files;
    };
    await write('docs/index.md','# Home\n');
    return {root,write,read,snapshot};
}

test('linked examples are escaped code and byte-identical to a literal fence; disabled mode is inert',async t=>{
    const {root,write,read,snapshot}=await fixture(t);
    const text='<script>alert("not executable")</script>\n\x60\x60\x60js snippet=secret\n<data a="&">\n秘密';
    await write('examples/code.txt',text.replaceAll('\n','\r\n')+'\r\n');
    for(const base of ['/','/project/']){
        const cfg={base,search:'body'};
        await write('docs/index.md','# Home\n\n'+literal(text));await build(cfg,root);
        const before=await snapshot();
        await write('docs/index.md','# Home\n\n'+fence('example'));
        await build({...cfg,snippets:{example:'examples/code.txt'}},root);
        assert.deepEqual(await snapshot(),before);
        const page=await read('index.html');
        assert.match(page,/&#x3C;script>alert/);assert.doesNotMatch(page,/<script|<data/);
        assert.doesNotMatch(await read('_search/index.html'),/not executable|秘密/);
        assert.ok(!Object.keys(before).some(p=>p.includes('code.txt')));
        await build(cfg,root);assert.doesNotMatch(await read('index.html'),/not executable/);
    }
    // Printing a longer fenced Markdown example does not trigger its contents.
    await write('docs/index.md','# Home\n\n'+literal(fence('missing'),'md'));
    await build({snippets:{example:'examples/code.txt'}},root);
    assert.match(await read('index.html'),/snippet=missing/);
});

test('whole files and unique named regions stay text; malformed or missing regions and refs fail safely',async t=>{
    const {root,write,read,snapshot}=await fixture(t);
    const valid='// #region one\n  let x = 1;\n// #endregion one\n\n// #region two\nlet y = 2;\n// #endregion\n';
    await write('examples/example.js',valid);
    await write('examples/example.py','# region part\nprint(3)\n#endregion part\n');
    await write('examples/example.html','<!-- #region part -->\n<p>4</p>\n<!-- #endregion -->\n');
    const cfg={snippets:{one:{file:'examples/example.js',region:'one'},whole:'examples/example.js',
        python:{file:'examples/example.py',region:'part'},html:{file:'examples/example.html',region:'part'}}};
    const source='# Home\n\n'+fence('one','js')+'\n\n'+fence('python','py')+'\n\n'+fence('html','html');
    await write('docs/index.md',source);await build(cfg,root);
    const page=await read('index.html');assert.match(page,/  let x = 1;/);assert.doesNotMatch(page,/let y|#region/);
    assert.match(page,/print\(3\)/);assert.match(page,/&#x3C;p>4&#x3C;\/p>/);
    await write('docs/index.md',source+'\n\n'+fence('whole','js'));await build(cfg,root);
    assert.match(await read('index.html'),/#region one/);const good=await snapshot();
    for(const value of [
        '// #region one\nx\n', '// #region one\n// #region two\nx\n// #endregion two\n// #endregion one',
        '// #region one\nx\n// #endregion two', '// #region one\nx\n// #endregion\n// #region one\ny\n// #endregion',
        '// #region one\n\n// #endregion', '// #region other\nx\n// #endregion', '// #region one\nx\n<!-- #endregion -->',
        '// #region one\nx\n// #endregion\n// #region bad name\ny\n// #endregion'
    ]){
        await write('examples/example.js',value);
        await assert.rejects(build(cfg,root),/snippet/i);assert.deepEqual(await snapshot(),good);
    }
    await write('examples/example.js',valid);
    for(const markup of [fence('missing'),fence('../secret'),fence('one extra'), '\x60\x60\x60snippet=one\n\x60\x60\x60',
        '\x60\x60\x60text snippet=one\nmanual code\n\x60\x60\x60']){
        await write('docs/index.md','# Home\n\n'+markup);
        await assert.rejects(build(cfg,root),/Invalid snippet in index.md:/);assert.deepEqual(await snapshot(),good);
    }
});

test('snippet allowlist rejects invalid, escaping, non-text, symlinked and oversized sources and per-page expansion',async t=>{
    const {root,write,snapshot}=await fixture(t);
    await write('examples/safe.txt','normal');await write('docs/index.md','# Home\n\n'+fence('sample'));
    await build({snippets:{sample:'examples/safe.txt'}},root);const good=await snapshot();
    await write('examples/binary.txt',Buffer.from([0,255]));
    await write('examples/invalid.txt',Buffer.from([0xc3,0x28]));
    await write('examples/huge.txt','x'.repeat(2*1024*1024+1));
    await write('examples/too-long.txt','x'.repeat(64*1024+1));
    await write('examples/large.txt','x'.repeat(64*1024));
    await symlink(join(root,'examples/safe.txt'),join(root,'examples/link.txt'));
    await symlink(join(root,'examples'),join(root,'alias'));
    for(const value of ['../secret.txt','/etc/passwd','https://example.invalid/source.js','examples/link.txt','alias/safe.txt','examples',
        'docs/index.md','dist-docs/index.html','examples/missing.txt','examples/binary.txt','examples/invalid.txt','examples/huge.txt',
        'examples/too-long.txt',{file:'examples/safe.txt',region:'bad name'},{file:'examples/safe.txt',path:'unexpected'}]){
        await assert.rejects(build({snippets:{sample:value}},root));assert.deepEqual(await snapshot(),good);
    }
    for(const snippets of [true,[],{sample:{get file(){throw Error('getter should not run');}}},Object.create({sample:'examples/safe.txt'})])
        await assert.rejects(check({snippets},root),/snippet/i);
    await assert.rejects(check({snippets:Object.fromEntries(Array.from({length:129},(_,i)=>['entry'+i,'examples/safe.txt']))},root),/128 entries/);
    const largeRegions={};
    for(let i=0;i<5;i++){
        const file='examples/large-'+i+'.js';
        await write(file,'// #region part\nx\n// #endregion\n<!-- #region '+ ' '.repeat(1800000));
        largeRegions['entry'+i]={file,region:'part'};
    }
    // Long non-marker lines must not make region parsing backtrack or expand.
    assert.equal((await check({snippets:{sample:largeRegions.entry0}},root)).pages,1);
    await assert.rejects(check({snippets:largeRegions},root),/size limit/);
    await write('docs/index.md','# Home\n\n'+Array(9).fill(fence('sample')).join('\n\n'));
    await assert.rejects(build({snippets:{sample:'examples/large.txt'}},root),/512 KiB/);assert.deepEqual(await snapshot(),good);
    await write('docs/index.md','# Home\n\n'+Array(129).fill(fence('sample')).join('\n\n'));
    await assert.rejects(check({snippets:{sample:'examples/safe.txt'}},root),/128 snippet/);
});

test('snippet names are scoped to their collection; a site allowlist cannot override version ownership',async t=>{
    const {root,write,read}=await fixture(t);
    await write('examples/current.txt','latest-code');await write('examples/old.txt','old-code');
    await write('docs/index.md','# Current\n\n'+fence('sample'));
    await write('old/index.md','# Old\n\n'+fence('sample'));
    const cfg={base:'/project/',entry:'/current/',collections:[
        {label:'Current',source:'docs',entry:'/current/',snippets:{sample:'examples/current.txt'}},
        {label:'Old',source:'old',entry:'/old/',snippets:{sample:'examples/old.txt'}}
    ]};
    await build(cfg,root);
    assert.match(await read('current/index.html'),/latest-code/);assert.doesNotMatch(await read('current/index.html'),/old-code/);
    assert.match(await read('old/index.html'),/old-code/);
    await assert.rejects(check({...cfg,snippets:{sample:'examples/current.txt'}},root),/collections requires/);
    await assert.rejects(check({...cfg,collections:[{...cfg.collections[0],snippets:{sample:'old/index.md'}},cfg.collections[1]]},root),/outside output and docs sources/);
    await assert.rejects(check({...cfg,collections:[cfg.collections[0],{...cfg.collections[1],snippets:{}}]},root),/unknown snippet sample/);
});

test('watched preview reads edited snippet files and retains last good output on deletion or malformed regions',async t=>{
    const {root,write}=await fixture(t);
    await write('docs/index.md','# Home\n\n'+fence('sample','js'));
    const source=value=>'// #region example\n'+value+'\n// #endregion example\n';
    await write('examples/sample.js',source('console.log(1)'));
    await write('lume.config.mjs',"export default {base:'/project/',snippets:{sample:{file:'examples/sample.js',region:'example'}}}");
    const server=createServer();await new Promise((res,rej)=>{server.once('error',rej);server.listen(0,'127.0.0.1',res);});
    const port=server.address().port;await new Promise(res=>server.close(res));
    const child=spawn(process.execPath,[fileURLToPath(new URL('../src/cli.js',import.meta.url)),'preview','--watch',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
    t.after(()=>child.kill());let logs='';child.stdout.on('data',d=>logs+=d);child.stderr.on('data',d=>logs+=d);
    async function until(predicate){
        const end=Date.now()+15000;
        while(Date.now()<end){if(await predicate())return;await new Promise(r=>setTimeout(r,100));}
        assert.fail('Preview timed out: '+logs);
    }
    const url='http://127.0.0.1:'+port+'/project/';
    await until(()=>logs.includes('Preview: '+url));
    const page=async()=>{const r=await fetch(url);assert.equal(r.status,200);return r.text();};
    assert.match(await page(),/console.log\(1\)/);
    await write('examples/sample.js',source('console.log(200)'));
    await until(()=>logs.match(/Preview rebuilt/g)?.length===2);
    const good=await page();assert.match(good,/console.log\(200\)/);
    await rm(join(root,'examples/sample.js'));
    await until(()=>logs.includes('Preview rebuild failed'));assert.equal(await page(),good);
    await write('examples/sample.js','// #region example\nconsole.log(3)\n');
    await until(()=>logs.match(/Preview rebuild failed/g)?.length===2);assert.equal(await page(),good);
    await write('examples/sample.js',source('console.log(3)'));
    await until(()=>logs.match(/Preview rebuilt/g)?.length===3);
    assert.match(await page(),/console.log\(3\)/);
});
