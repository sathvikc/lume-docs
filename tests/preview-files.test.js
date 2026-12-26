import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,mkdir,writeFile,rm,rename,symlink } from 'node:fs/promises';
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
