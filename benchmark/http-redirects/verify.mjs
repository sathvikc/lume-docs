// Local HTTP/browser evidence; never deploys to a provider.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdtemp, readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { importWithChangelog } from '../../examples/lume-js-docs/import-changelog.mjs';
import { importRelease28 } from '../../examples/lume-js-docs/import-release-28.mjs';

const args = process.argv.slice(2);
if (args.length !== 5 || !process.env.PLAYWRIGHT_CORE || !process.env.CHROMIUM)
    throw Error('Usage: PLAYWRIGHT_CORE=<module> CHROMIUM=<binary> node verify.mjs <Lume.js checkout> <old original site> <released original site> <baseline installed CLI> <candidate installed CLI>');
const [checkout, oldSite, releasedSite, baselineCli, cli] = args.map(p=>path.resolve(p));
const exporter=path.join(path.dirname(cli),'../examples/http-redirects/export.mjs');
const {parse}=await import(pathToFileURL(createRequire(path.join(checkout,'package.json')).resolve('parse5')));
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const {exportRules}=await import(pathToFileURL(exporter));
const readJSON=async file=>JSON.parse(await readFile(file,'utf8'));
const nodes=node=>[node,...(node.childNodes??[]).flatMap(nodes)];
const attr=(node,key)=>node?.attrs?.find(a=>a.name===key)?.value;
const ids=async (dir,route)=>{
    const all=nodes(parse(await readFile(path.join(dir,route,'index.html'),'utf8')));
    return new Set(nodes(all.find(n=>n.tagName==='article')).map(n=>attr(n,'id')).filter(Boolean));
};
async function hashes(dir,rel=''){
    const result={};
    for(const entry of await readdir(path.join(dir,rel),{withFileTypes:true})){
        const name=path.join(rel,entry.name);
        if(entry.isDirectory())Object.assign(result,await hashes(dir,name));
        else if(entry.isFile())result[name]=createHash('sha256').update(await readFile(path.join(dir,name))).digest('hex');
        else throw Error('Unexpected output entry: '+name);
    }
    return result;
}
const configFile=(dir,config)=>writeFile(path.join(dir,'lume.config.mjs'),'export default '+JSON.stringify(config,null,2)+';\n');
const build=(entry,dir)=>{for(const command of ['check','build'])execFileSync(process.execPath,[entry,command],{cwd:dir,stdio:'inherit'});};
const query='?from=old%2Fv&keep=1&keep=2';

// This server is a narrowly scoped proof harness. It intentionally chooses
// query passthrough, not a reproduction of either provider's CDN behavior.
async function localServer(out,base,ruleText){
    const map=new Map(ruleText.trim().split('\n').filter(Boolean).map(line=>{
        const [source,location,status]=line.split(' ');
        assert.equal(status,'302');
        return [source,location];
    }));
    const type={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif'};
    const server=createServer(async(req,res)=>{
        if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
        const raw=req.url, at=raw.indexOf('?'), filename=at===-1?raw:raw.slice(0,at), search=at===-1?'':raw.slice(at);
        if(!filename.startsWith(base)||!/^\/(?:[A-Za-z0-9_][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_.-]*$/.test(filename)||filename.split('/').some(s=>s==='.'||s==='..')){
            res.writeHead(404).end();return;
        }
        if(map.has(filename)){
            const [target,fragment]=map.get(filename).split('#');
            res.writeHead(302,{Location:target+search+(fragment===undefined?'':'#'+fragment),'Cache-Control':'no-store'}).end();return;
        }
        const file=path.join(out,filename.slice(base.length)+(filename.endsWith('/')?'index.html':''));
        let body;
        try{body=await readFile(file);}catch{res.writeHead(404).end();return;}
        res.writeHead(200,{'Content-Type':type[path.extname(file)]??'application/octet-stream','Content-Length':body.length});
        res.end(req.method==='HEAD'?undefined:body);
    });
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
    return {server,origin:'http://127.0.0.1:'+server.address().port,map,
        close:async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}};
}

async function browserProof(browser,out,base,rules,cases){
    const actual=await localServer(out,base,rules);
    const staticOnly=await localServer(out,base,'');
    const ctx=await browser.newContext({javaScriptEnabled:false}),tab=await ctx.newPage();
    const errors=[],outside=[];
    tab.on('pageerror',e=>errors.push(String(e)));
    await ctx.route('**/*',route=>{
        if([actual.origin,staticOnly.origin].some(origin=>route.request().url().startsWith(origin+'/')))return route.continue();
        outside.push(route.request().url());return route.abort();
    });
    const prefix=base.slice(0,-1);
    const select=(route,origin)=>origin+prefix+route;
    let moved=0,legacy=0,fixed=0,raw=0;
    try {
        for(const c of cases){
            const source=select(c.from,actual.origin)+query+'#'+encodeURIComponent(c.incoming);
            const expected=select(c.to,actual.origin)+query+'#'+encodeURIComponent(c.wanted);
            const response=await fetch(source,{redirect:'manual'});
            assert.equal(response.status,302);
            assert.equal(response.headers.get('location'),prefix+c.to+query+(c.fixed?'#'+encodeURIComponent(c.wanted):''));
            assert.equal(await response.text(),'');raw++;
            const browserResponse=await tab.goto(source,{waitUntil:'domcontentloaded'});
            assert.equal(browserResponse.status(),200);
            assert.equal(tab.url(),expected);
            assert.equal(await tab.locator('article').count(),1);
            assert.ok(await tab.evaluate(id=>document.getElementById(id)!==null,c.wanted),expected);
            if(c.kind==='moved')moved++;
            else if(c.kind==='legacy')legacy++;
            if(c.fixed)fixed++;
        }
        assert.equal((await fetch(actual.origin+prefix+'/unknown/',{redirect:'manual'})).status,404);
        const representative=cases.find(c=>!c.fixed);
        const fallbackFrom=select(representative.from,staticOnly.origin)+query+'#'+encodeURIComponent(representative.incoming);
        await tab.goto(fallbackFrom);
        await tab.waitForURL(u=>u.pathname===prefix+representative.to);
        assert.equal(await tab.locator('article').count(),1);
        const oldFragmentPreserved=new URL(tab.url()).hash==='#'+encodeURIComponent(representative.incoming);
        const oldQueryPreserved=new URL(tab.url()).search===query;
        assert.equal(oldFragmentPreserved,false);
        assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
        return {moved,legacy,fixed,raw,actualQueryAndFragmentPreserved:cases.length,
            htmlFallbackReachedPage:true,htmlFallbackPreservedIncomingFragment:oldFragmentPreserved,htmlFallbackPreservedQuery:oldQueryPreserved};
    }finally{await ctx.close();await actual.close();await staticOnly.close();}
}

async function exportProof(out,base){
    const before=await hashes(out), map=await readJSON(path.join(out,'redirects.json'));
    const cloud=execFileSync(process.execPath,[exporter,out,base,'cloudflare-pages'],{encoding:'utf8'});
    const netlify=execFileSync(process.execPath,[exporter,out,base,'netlify','301'],{encoding:'utf8'});
    assert.deepEqual(cloud.trim().split('\n'),Object.entries(map).map(([from,to])=>base.slice(0,-1)+from+' '+to+' 302').sort());
    assert.deepEqual(netlify.trim().split('\n'),cloud.trim().split('\n').map(line=>line.replace(/ 302$/,' 301!')));
    assert.deepEqual(await hashes(out),before);
    return cloud;
}

const temp=await mkdtemp(path.join(os.tmpdir(),'lume-http-bookmarks-'));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
    for(const base of ['/','/lume-js/']){
        const name=base==='/'?'root':'subpath';
        const old=path.join(temp,name+'-old'),next=path.join(temp,name+'-next');
        const prev=await importWithChangelog(checkout,oldSite,old,base);
        const current=await importRelease28(checkout,releasedSite,next,base);
        const out=path.join(next,'dist-docs'),oldOut=path.join(old,'dist-docs');
        build(baselineCli,old);
        build(baselineCli,next);
        const prior=await hashes(out);
        const sourceBefore=await hashes(path.join(next,'content'));
        build(cli,next);
        assert.deepEqual(await hashes(out),prior);
        const priorPages=prev.collections.find(c=>c.entry==='/docs/next/').navigation.flatMap(s=>s.pages);
        const releasedPages=current.collections.find(c=>c.entry==='/docs/').navigation.flatMap(s=>s.pages);
        const currentRoutes=new Set((await readJSON(path.join(out,'manifest.json'))).map(p=>p.route));
        const moved={},cases=[];
        let actualArticleIds=0;
        for(const p of priorPages){
            const matches=releasedPages.filter(q=>q.file===p.file);
            assert.equal(matches.length,1,p.file);
            const to=matches[0].route;
            assert.ok(!currentRoutes.has(p.route)&&!Object.hasOwn(current.redirects,p.route)&&!Object.hasOwn(moved,p.route),p.route);
            moved[p.route]=to;
            const oldIds=await ids(oldOut,p.route),newIds=await ids(out,to);
            for(const id of oldIds){assert.ok(newIds.has(id),p.route+'#'+id);actualArticleIds++;}
            const incoming=[...oldIds].at(-1);
            assert.ok(incoming);cases.push({from:p.route,to,incoming,wanted:incoming,kind:'moved'});
        }
        assert.equal(cases.length,47);
        for(const [from,destination] of Object.entries(current.redirects)){
            const [to,raw]=destination.split('#'), targetIds=await ids(out,to);
            const fixed=raw!==undefined, wanted=fixed?decodeURIComponent(raw):[...targetIds].at(-1);
            assert.ok(wanted&&targetIds.has(wanted),destination);
            const incoming=fixed?[...targetIds].find(id=>id!==wanted):wanted;
            assert.ok(incoming&&(!fixed||incoming!==wanted),destination);
            cases.push({from,to,incoming,wanted,fixed,kind:'legacy'});
        }
        assert.equal(cases.length,93);
        current.redirects={...current.redirects,...moved};
        await configFile(next,current);
        build(baselineCli,next);
        const promoted=await hashes(out);
        build(cli,next);
        assert.deepEqual(await hashes(out),promoted);
        assert.deepEqual(await hashes(path.join(next,'content')),sourceBefore);
        const cloud=await exportProof(out,base);
        const real=await browserProof(browser,out,base,cloud,cases);

        // Independently exercise a renamed heading alias and explicit Unicode
        // fragment through actual generated fallback/reading HTML.
        const control=path.join(temp,name+'-aliases');
        await mkdir(path.join(control,'docs'),{recursive:true});
        await writeFile(path.join(control,'docs/index.md'),'# Start\n');
        await writeFile(path.join(control,'docs/usage.md'),'# Usage\n\n## Café\n\nUse it.\n\n## Current\n');
        await configFile(control,{base,headingIds:'github',headingAliases:{'usage.md':{ancien:'café'}},
            redirects:{'/retired/':'/usage/','/fixed/':'/usage/#caf%C3%A9','/fixed-old/':'/usage/#ancien'}});
        build(cli,control);
        const controlOut=path.join(control,'dist-docs'),controlRules=await exportProof(controlOut,base);
        const alias=await browserProof(browser,controlOut,base,controlRules,[
            {from:'/retired/',to:'/usage/',incoming:'ancien',wanted:'ancien'},
            {from:'/fixed/',to:'/usage/',incoming:'current',wanted:'café',fixed:true},
            {from:'/fixed-old/',to:'/usage/',incoming:'current',wanted:'ancien',fixed:true}
        ]);
        // Stale fallback or wrong base fails without writing a partial rule file.
        await assert.rejects(exportRules(controlOut,{base:base==='/'?'/wrong/':'/',provider:'cloudflare-pages'}));
        const fallback=path.join(controlOut,'retired/index.html'),saved=await readFile(fallback);
        await writeFile(fallback,'<p>Not a redirect</p>');
        await assert.rejects(exportRules(controlOut,{base,provider:'cloudflare-pages'}),/fallback/);
        await writeFile(fallback,saved);
        console.log('BOOKMARK-PROOF '+JSON.stringify({base,actualArticleIds,defaultFiles:Object.keys(prior).length,
            promotedFiles:Object.keys(promoted).length,sourceUnchanged:true,exactRules:cases.length,real,alias}));
    }
}finally{await browser.close();await rm(temp,{recursive:true,force:true});}
