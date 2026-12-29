import test from 'node:test';
import assert from 'node:assert/strict';
import {checkRelease,checkMainCI,checkLiveRelease,currentTagCommit} from '../scripts/release-gate.mjs';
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


test('final npm gate re-reads main, the exact peeled tag, the published release and latest CI',()=>{
    const annotation='c'.repeat(40),release={...npm.event.release,id:21};
    const run={head_sha:sha,head_branch:'main',event:'push',run_number:3,run_attempt:1,status:'completed',conclusion:'success'};
    const input={...npm,event:{...npm.event,release},distTag:'latest'};
    const routes={
        'actions/workflows/ci.yml/runs':{workflow_runs:[run]},
        'git/ref/tags/v0.45.0':{object:{type:'tag',sha:annotation}},
        ['git/tags/'+annotation]:{sha:annotation,object:{type:'commit',sha}},
        'releases/tags/v0.45.0':release,
        'git/ref/heads/main':{object:{type:'commit',sha}}
    };
    assert.deepEqual(checkLiveRelease(input,(endpoint,queries)=>{
        if(endpoint==='actions/workflows/ci.yml/runs') assert.deepEqual(queries,{head_sha:sha,branch:'main',event:'push',per_page:'100'});
        assert.ok(Object.hasOwn(routes,endpoint));return routes[endpoint];
    }),{version:'0.45.0',dist_tag:'latest'});
    for(const [endpoint,replacement] of [
        ['git/ref/heads/main',{object:{type:'commit',sha:other}}],
        ['git/ref/tags/v0.45.0',{object:{type:'commit',sha:other}}],
        ['git/tags/'+annotation,{sha:annotation,object:{type:'commit',sha:other}}],
        ['releases/tags/v0.45.0',{...release,id:22}],
        ['releases/tags/v0.45.0',{...release,prerelease:true}],
        ['releases/tags/v0.45.0',{...release,draft:true}],
        ['actions/workflows/ci.yml/runs',{workflow_runs:[run,{...run,run_attempt:2,status:'in_progress'}]}],
        ['actions/workflows/ci.yml/runs',{workflow_runs:[run,{...run,run_attempt:2,conclusion:'failure'}]}]
    ]) assert.throws(()=>checkLiveRelease(input,key=>key===endpoint?replacement:routes[key]));
    assert.throws(()=>checkLiveRelease({...input,distTag:'next'},key=>routes[key]));
    assert.equal(currentTagCommit(()=>({object:{type:'commit',sha}}),'v0.45.0'),sha);
    assert.throws(()=>currentTagCommit(()=>({object:{type:'blob',sha}}),'v0.45.0'));
    assert.throws(()=>currentTagCommit(()=>({sha:annotation,object:{type:'tag',sha:annotation}}),'v0.45.0'));
});

test('final Pages gate reads only current main and latest matching CI',()=>{
    const run={head_sha:sha,head_branch:'main',event:'push',run_number:3,run_attempt:1,status:'completed',conclusion:'success'};
    const requests=[];
    const get=endpoint=>{requests.push(endpoint);return endpoint.startsWith('actions/')?{workflow_runs:[run]}:{object:{type:'commit',sha}};};
    assert.deepEqual(checkLiveRelease(pages,get),{version:'0.45.0'});
    assert.deepEqual(requests,['actions/workflows/ci.yml/runs','git/ref/heads/main']);
    assert.throws(()=>checkLiveRelease(pages,endpoint=>endpoint.startsWith('actions/')?{workflow_runs:[run]}:{object:{type:'commit',sha:other}}));
    assert.throws(()=>checkLiveRelease(pages,endpoint=>endpoint.startsWith('actions/')?{workflow_runs:[]}:{object:{type:'commit',sha}}));
});
