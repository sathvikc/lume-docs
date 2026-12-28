import test from 'node:test';
import assert from 'node:assert/strict';
import fs, { mkdtemp,mkdir,writeFile,rm,rename,symlink } from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { ownedOutput,marker,markerText,replaceOutput } from '../src/output.js';
import { previewRevision,readWatched } from '../src/preview-files.js';

async function fixture(t){
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-preview-files-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    const output=path.join(root,'dist-docs'),lock=path.join(root,'.lume-build-lock');
    const page=path.join(output,'index.html');
    async function prepare(dir,text){
        await mkdir(dir);await writeFile(path.join(dir,marker),markerText);
        if(text!==undefined)await writeFile(path.join(dir,'index.html'),text);
        await writeFile(path.join(dir,'404.html'),'strict missing');
    }
    await prepare(output,'old');
    const revision=previewRevision();
    const get=(head=false,wait=1000)=>readWatched(output,page,lock,head,revision,wait);
    return {root,output,lock,prepare,get};
}
test('watched file reads wait through a real replacement gap and use one generation',async t=>{
    const {root,output,lock,prepare,get}=await fixture(t);
    const old=await get();
    await mkdir(lock);
    // A slow preparation stage does not block a stable existing page.
    assert.deepEqual(await get(),old);
    const stage=path.join(root,'stage');await prepare(stage,'new');
    let signal,release;const gap=new Promise(r=>signal=r),resume=new Promise(r=>release=r);
    const swap=replaceOutput(root,output,stage,await ownedOutput(output),async(from,to)=>{
        await rename(from,to);
        if(from===output){signal();await resume;}
    }).finally(()=>rm(lock,{recursive:true}));
    await gap;
    let settled=false;
    const reading=get().then(value=>{settled=true;return value;}),heading=get(true);
    await new Promise(r=>setTimeout(r,100));assert.equal(settled,false);
    release();await swap;
    const [body,head]=await Promise.all([reading,heading]);
    assert.equal(body.status,200);assert.equal(body.data.toString(),'new');
    assert.equal(head.status,200);assert.equal(head.data,undefined);
    assert.notEqual(body.revision,old.revision);assert.equal(body.revision,head.revision);
});
test('failed output replacement restores the previous generation without announcing a rebuild',async t=>{
    const {root,output,lock,prepare,get}=await fixture(t);
    const original=await get();
    await mkdir(lock);const stage=path.join(root,'stage');await prepare(stage,'uncommitted');
    let signal,release;const gap=new Promise(r=>signal=r),resume=new Promise(r=>release=r);
    const swap=replaceOutput(root,output,stage,await ownedOutput(output),async(from,to)=>{
        if(from===stage)throw Error('injected second rename failure');
        await rename(from,to);
        if(from===output){signal();await resume;}
    }).finally(()=>rm(lock,{recursive:true}));
    const reject=assert.rejects(swap,/injected second rename failure/);
    await gap;let settled=false;const reading=get().then(value=>{settled=true;return value;});
    await new Promise(r=>setTimeout(r,100));assert.equal(settled,false);release();await reject;
    assert.deepEqual(await reading,original);
    assert.deepEqual(await get(),original);
});
test('genuine deletion, bounded outage and unowned output retain strict error semantics',async t=>{
    const {root,output,lock,prepare,get}=await fixture(t);
    const before=await get();
    const stage=path.join(root,'stage');await prepare(stage,undefined);
    await mkdir(lock);await replaceOutput(root,output,stage,await ownedOutput(output));await rm(lock,{recursive:true});
    const deleted=await get(),head=await get(true);
    assert.equal(deleted.status,404);assert.equal(deleted.data.toString(),'strict missing');assert.equal(deleted.revision,undefined);
    assert.equal(head.status,404);assert.notEqual(head.revision,before.revision);
    await mkdir(lock);await rename(output,path.join(root,'saved'));
    const unavailable=await get(false,80);assert.equal(unavailable.status,503);assert.equal(unavailable.revision,undefined);
    await rm(lock,{recursive:true});
    await mkdir(output);await writeFile(path.join(output,'index.html'),'unowned sentinel');
    assert.deepEqual(await get(),{status:404,extension:'.html'});
    await rm(output,{recursive:true});await symlink(path.join(root,'saved'),output,'dir');
    assert.deepEqual(await get(),{status:404,extension:'.html'});
});

test('an absent fallback or symlinked build lock does not block a watched 404',async t=>{
    const {root,output,lock}=await fixture(t);
    await rm(path.join(output,'404.html'));
    const notLock=path.join(root,'ordinary-directory');
    await mkdir(notLock);
    await symlink(notLock,lock,'dir');
    const miss=await readWatched(output,path.join(output,'missing'),lock,false,previewRevision(),1000);
    assert.deepEqual(miss,{status:404,extension:'.html',data:undefined,revision:undefined});
});

test('watch preview confirms a transient miss against the same generation before returning a 404',async t=>{
    const {output,get}=await fixture(t);
    const file=path.join(output,'index.html'),original=fs.lstat;
    let attempts=0;
    const stat=t.mock.method(fs,'lstat',(name,opts)=>{
        if(name===file&&++attempts<=2)return Promise.reject(Object.assign(new Error('Transient file visibility'),{code:'ENOENT'}));
        return original(name,opts);
    });
    syncBuiltinESMExports();
    try {
        const response=await get();
        assert.equal(response.status,200);
        assert.equal(response.data.toString(),'old');
        assert.ok(attempts>=3);
    } finally {
        stat.mock.restore();
        syncBuiltinESMExports();
    }
});

test('watched preview does not serve a symlink at a requested leaf',async t=>{
    const {root,output,lock}=await fixture(t);
    const link=path.join(output,'alias.html');
    const original=path.join(output,'index.html');
    await symlink(original,link);
    const result=await readWatched(output,link,lock,false,previewRevision(),1000);
    assert.equal(result.status,404);
    assert.equal(result.data.toString(),'strict missing');
    assert.equal(result.revision,undefined);
    await rm(link);
    await writeFile(path.join(root,'control.txt'),'kept');
    assert.equal((await readWatched(output,original,lock,false,previewRevision(),1000)).data.toString(),'old');
});

test('watched preview refuses a marker that stops being a regular file during ownership validation',async t=>{
    const {root,output,get}=await fixture(t);
    const markerPath=path.join(output,marker), previous=path.join(root,'previous-marker');
    const original=fs.lstat;
    const mock=t.mock.method(fs,'lstat',async(name,options)=>{
        if(name===markerPath&&options?.bigint){
            await rename(markerPath,previous);
            await mkdir(markerPath);
        }
        return original(name,options);
    });
    syncBuiltinESMExports();
    try {
        assert.deepEqual(await get(),{status:404,extension:'.html'});
        assert.equal((await original(markerPath)).isDirectory(),true);
    } finally {
        mock.mock.restore();
        syncBuiltinESMExports();
    }
});
