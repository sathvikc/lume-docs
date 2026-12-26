// Prove a release promotion using actual pinned Lume.js snapshots.
// No generator changes, network requests, or edits to either source repository.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import { importWithChangelog } from './import-changelog.mjs';
import { importRelease28 } from './import-release-28.mjs';

const [checkoutArg, historicalArg, releasedArg, cliArg] = process.argv.slice(2);
if (!checkoutArg || !historicalArg || !releasedArg || !cliArg)
    throw Error('Usage: node verify-promotion.mjs <Lume.js checkout> <historical original build> <released original build> <installed CLI>');
const [checkout, historical, released, cli] = [checkoutArg, historicalArg, releasedArg, cliArg].map(p=>path.resolve(p));
const { parse } = await import(pathToFileURL(createRequire(path.join(checkout,'package.json')).resolve('parse5')));
const json = async file=>JSON.parse(await readFile(file,'utf8'));
const nodes = node=>[node,...(node.childNodes??[]).flatMap(nodes)];
const attr = (node,key)=>node?.attrs?.find(a=>a.name===key)?.value;
const page = async(root,route)=>nodes(parse(await readFile(path.join(root,route,'index.html'),'utf8')));
const articleIds = all=>new Set(nodes(all.find(n=>n.tagName==='article')).map(n=>attr(n,'id')).filter(Boolean));
const byFile = c=>c.navigation.flatMap(section=>section.pages);
const digest = data=>createHash('sha256').update(data).digest('hex');
async function tree(root,dir=''){
    const files=new Map();
    for(const entry of await readdir(path.join(root,dir),{withFileTypes:true})){
        const rel=path.join(dir,entry.name);
        if(entry.isDirectory())for(const [key,value] of await tree(root,rel))files.set(key,value);
        else if(entry.isFile())files.set(rel,digest(await readFile(path.join(root,rel))));
        else throw Error('Unexpected output entry: '+rel);
    }
    return files;
}
function propose(previous,next,occupied,existing) {
    const redirects={};const issues=[];
    for(const from of previous){
        const matches=next.filter(p=>p.file===from.file);
        if(matches.length!==1){issues.push({route:from.route,reason:matches.length?'ambiguous file':'missing file'});continue;}
        const to=matches[0].route;
        if(from.route===to)continue;
        if(occupied.has(from.route)||Object.hasOwn(existing,from.route)||Object.hasOwn(redirects,from.route)){
            issues.push({route:from.route,reason:'occupied source route'});continue;
        }
        redirects[from.route]=to;
    }
    return {redirects,issues};
}
async function browserProof(dir,base,redirects,oldOut) {
    if(!process.env.PLAYWRIGHT_CORE&&!process.env.CHROMIUM)return null;
    if(!process.env.PLAYWRIGHT_CORE||!process.env.CHROMIUM)throw Error('Set both PLAYWRIGHT_CORE and CHROMIUM for browser checks');
    const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
    const port=4267, origin='http://127.0.0.1:'+port, url=route=>origin+base.slice(0,-1)+route;
    const child=spawn(process.execPath,[cli,'preview',String(port)],{cwd:dir,stdio:['ignore','pipe','inherit']});
    let browser;
    try{
        await new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>reject(Error('Preview startup timeout')),15000);
            child.stdout.once('data',()=>{clearTimeout(timer);resolve();});
            child.once('error',error=>{clearTimeout(timer);reject(error);});
            child.once('exit',code=>{clearTimeout(timer);reject(Error('Preview exited: '+code));});
        });
        browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
        const ctx=await browser.newContext(), tab=await ctx.newPage();
        const errors=[],outside=[];
        tab.on('pageerror',e=>errors.push(String(e)));
        await ctx.route('**/*',request=>{
            if(request.request().url().startsWith(origin+'/'))return request.continue();
            outside.push(request.request().url());return request.abort();
        });
        async function navigate(from,to,id){
            try{await tab.goto(from);}catch(e){if(!String(e).includes('net::ERR_ABORTED'))throw e;}
            await tab.waitForURL(to);await tab.waitForLoadState('domcontentloaded');
            assert.equal(tab.url(),to);
            assert.equal(await tab.locator('article').count(),1);
            if(id)assert.ok(await tab.evaluate(id=>document.getElementById(id)!==null,id));
        }
        let bookmarked=0;
        for(const [from,to] of Object.entries(redirects)){
            const id=[...articleIds(await page(oldOut,from))].at(-1);
            assert.ok(id,from);
            const fragment='#'+encodeURIComponent(id);
            await navigate(url(from+fragment),url(to+fragment),id);bookmarked++;
        }
        assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);await ctx.close();
        const off=await browser.newContext({javaScriptEnabled:false}), reader=await off.newPage();
        const [from,to]=Object.entries(redirects)[0];
        const id=[...articleIds(await page(oldOut,from))].at(-1);
        const fragment='#'+encodeURIComponent(id);
        await reader.goto(url(from+fragment));
        await reader.waitForURL(u=>u.pathname===new URL(url(to)).pathname);
        assert.equal(await reader.locator('article').count(),1);
        const noJsFragmentPreserved=new URL(reader.url()).hash===fragment;
        await off.close();
        return {bookmarked,noJsPageReached:true,noJsFragmentPreserved};
    }finally{
        await browser?.close();
        if(child.exitCode===null&&child.signalCode===null){child.kill();await new Promise(r=>child.once('exit',r));}
    }
}
const baseDir=await mkdtemp(path.join(os.tmpdir(),'lume-release-promotion-'));
try{
 for(const base of ['/','/lume-js/']){
    const old=path.join(baseDir,base==='/'?'old-root':'old-subpath');
    const next=path.join(baseDir,base==='/'?'new-root':'new-subpath');
    const previous=await importWithChangelog(checkout,historical,old,base);
    const current=await importRelease28(checkout,released,next,base);
    const source=previous.collections.find(c=>c.entry==='/docs/next/');
    const target=current.collections.find(c=>c.entry==='/docs/');
    const run=(dir,command)=>execFileSync(process.execPath,[cli,command],{cwd:dir,stdio:'inherit'});
    for(const dir of [old,next])for(const command of ['check','build'])run(dir,command);
    const oldOut=path.join(old,'dist-docs'), newOut=path.join(next,'dist-docs');
    const oldManifest=await json(path.join(oldOut,'manifest.json')), newManifest=await json(path.join(newOut,'manifest.json'));
    const occupied=new Set(newManifest.map(p=>p.route));
    const previousPages=byFile(source), nextPages=byFile(target);
    const {redirects,issues}=propose(previousPages,nextPages,occupied,current.redirects);
    assert.deepEqual(issues,[]);assert.equal(Object.keys(redirects).length,47);
    assert.equal(oldManifest.length,406);assert.equal(newManifest.length,406);
    assert.equal(oldManifest.filter(p=>!occupied.has(p.route)).length,47);
    assert.equal(Object.keys(previous.redirects).length,46);
    assert.deepEqual(current.redirects,previous.redirects);
    // Negative controls derived from actual release rows: do not silently guess.
    const one=previousPages[0], match=nextPages.find(p=>p.file===one.file);
    assert.equal(propose([one],[],occupied,{}).issues[0].reason,'missing file');
    assert.equal(propose([one],[match,match],occupied,{}).issues[0].reason,'ambiguous file');
    assert.equal(propose([one],[match],new Set([one.route]),{}).issues[0].reason,'occupied source route');
    // Check actual article IDs, including title anchors absent from manifest.json.
    let ids=0, retained=0, moved=0;
    for(const {route} of oldManifest.filter(p=>p.route.startsWith('/docs/'))){
        const to=redirects[route]??route;
        const before=articleIds(await page(oldOut,route));
        const after=articleIds(await page(newOut,to));
        for(const id of before){assert.ok(after.has(id),route+'#'+id+' -> '+to);ids++;}
        if(to===route)retained++;else moved++;
    }
    assert.equal(retained,356);assert.equal(moved,47);
    // Check that old stable source snapshots really survive at the archived path.
    const oldStable=previous.collections.find(c=>c.entry==='/docs/');
    const archive=current.collections.find(c=>c.entry==='/docs/2.7/');
    assert.equal(oldStable.githubSource.commit,archive.githubSource.commit);
    for(const p of byFile(oldStable)){
        const dest=byFile(archive).find(x=>x.file===p.file);assert.ok(dest,p.file);
        assert.deepEqual(await readFile(path.join(old,oldStable.source,p.file)),await readFile(path.join(next,archive.source,dest.file)));
    }
    const baseline=await tree(newOut);
    const sourceBefore=await tree(path.join(next,'content'));
    // Explicit promotion choice, made only in the disposable generated config.
    // Review these mappings before using the same approach in a real project.
    current.redirects={...current.redirects,...redirects};
    await writeFile(path.join(next,'lume.config.mjs'),'export default '+JSON.stringify(current,null,2)+';\n');
    for(const command of ['check','build'])run(next,command);
    const final=await tree(newOut);
    assert.deepEqual(await tree(path.join(next,'content')),sourceBefore);
    const changed=[...baseline].filter(([f,h])=>final.get(f)!==h).map(([f])=>f).sort();
    assert.deepEqual(changed,['404.html','index.html','redirects.json']);
    const added=[...final.keys()].filter(f=>!baseline.has(f)).sort();
    assert.deepEqual(added,Object.keys(redirects).map(r=>r.slice(1)+'index.html').sort());
    const built=await json(path.join(newOut,'redirects.json'));
    assert.deepEqual(built,Object.fromEntries(Object.entries(current.redirects).map(([from,to])=>[from,base.slice(0,-1)+to])));
    for(const [from,to] of Object.entries(redirects)){
        const all=await page(newOut,from), url=base.slice(0,-1)+to;
        assert.ok(all.some(n=>n.tagName==='meta'&&attr(n,'http-equiv')==='refresh'&&attr(n,'content')==='0; url='+url));
        assert.ok(all.some(n=>n.tagName==='a'&&attr(n,'href')===url));
    }
    const browser=await browserProof(next,base,redirects,oldOut);
    console.log(JSON.stringify({base,browser,oldDocs:403,oldRendered:406,newRendered:406,oldLegacyRedirects:46,missingRoutesBefore:moved,restoredRoutes:added.length,articleIdsChecked:ids,retainedPages:retained,changedBaselineFiles:changed,sourceUnchanged:true}));
 }
}finally{await rm(baseDir,{recursive:true,force:true});}
