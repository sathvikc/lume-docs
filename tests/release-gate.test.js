import test from 'node:test';
import assert from 'node:assert/strict';
import {checkRelease,checkMainCI} from '../scripts/release-gate.mjs';
const sha='a'.repeat(40),other='b'.repeat(40);
const npm={mode:'npm',eventName:'release',ref:'refs/tags/v0.45.0',sha,head:sha,main:sha,tagCommit:sha,version:'0.45.0',event:{action:'published',release:{tag_name:'v0.45.0',draft:false,prerelease:false,published_at:'2026-12-28T00:00:00Z'}}};
const pages={...npm,mode:'pages',eventName:'workflow_dispatch',ref:'refs/heads/main',event:{}};
test('release gate selects an explicit dist-tag only for a current published release',()=>{
    assert.deepEqual(checkRelease(npm),{version:'0.45.0',dist_tag:'latest'});
    assert.deepEqual(checkRelease({...npm,event:{...npm.event,release:{...npm.event.release,prerelease:true}}}),{version:'0.45.0',dist_tag:'next'});
    for(const changes of [{version:'1.0.0'},{version:'0.045.0'},{version:'0.45.0-alpha'},{head:other},{main:other},{tagCommit:other},{sha:'wrong'},{ref:'refs/heads/main'},{eventName:'push'},{event:{action:'created',release:npm.event.release}},{event:{action:'published',release:null}},{event:{action:'published',release:{...npm.event.release,tag_name:'v0.44.14'}}},{event:{action:'published',release:{...npm.event.release,draft:true}}},{event:{action:'published',release:{...npm.event.release,prerelease:'true'}}},...['tag_name','draft','prerelease','published_at'].map(key=>({event:{action:'published',release:{...npm.event.release,[key]:undefined}}}))]) assert.throws(()=>checkRelease({...npm,...changes}));
});
test('Pages requests are manual and current-main only',()=>{
    assert.deepEqual(checkRelease(pages),{version:'0.45.0'});
    for(const changes of [{eventName:'push'},{eventName:'release'},{ref:'refs/heads/evolution/lume-docs'},{head:other},{main:other},{mode:'unknown'}]) assert.throws(()=>checkRelease({...pages,...changes}));
});


test('main CI gate requires a completed successful push run for the exact commit',()=>{
    const run={head_sha:sha,head_branch:'main',event:'push',run_number:3,run_attempt:1,status:'completed',conclusion:'success'};
    assert.doesNotThrow(()=>checkMainCI(sha,{workflow_runs:[run]}));
    for(const response of [null,{}, {workflow_runs:[]}, ...[{head_sha:other},{head_branch:'feature'},{event:'pull_request'},{status:'in_progress'},{conclusion:'failure'}].map(change=>({workflow_runs:[{...run,...change}]}))]) assert.throws(()=>checkMainCI(sha,response));
    assert.throws(()=>checkMainCI(sha,{workflow_runs:[run,{...run,run_number:4,status:'in_progress'}]}));
    assert.throws(()=>checkMainCI(sha,{workflow_runs:[run,{...run,run_attempt:2,conclusion:'failure'}]}));
    assert.throws(()=>checkMainCI('bad-sha',{workflow_runs:[run]}));
});
