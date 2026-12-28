// Compare installed 0.44.12 and the candidate on ordinary and title-note
// inputs, including a controlled variant of a pinned real Russian document.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {cp,mkdir,mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {gzipSync,brotliCompressSync} from 'node:zlib';
import {performance} from 'node:perf_hooks';
import {chromium} from 'playwright';

const here=fileURLToPath(new URL('../../',import.meta.url));
if(!process.argv[2])throw Error('Usage: node benchmark/title-footnotes/verify.mjs OLD_CHECKOUT');
const prior=path.resolve(process.argv[2]),temp=await mkdtemp(path.join(tmpdir(),'lume-title-note-proof-'));
const ref='82705dd4c47e349ca05fab497283b5fa618f43b7',source='docs/ru/guide/markdown.md',sourceBlob='8bb7f161d0656d87010f6344d39932700c85411e',licenseBlob='93a897153237ffe428d1b9ad5660a22e9e0b9ca9';
const sha=(data,algorithm='sha256')=>createHash(algorithm).update(data).digest('hex');
const gitBlob=data=>sha(Buffer.concat([Buffer.from('blob '+data.length+'\0'),data]),'sha1');
const result={node:process.version,vitepress:{ref,source,sourceBlob,licenseBlob},archives:{},builds:[],controls:[],browser:[],timings:[]};
function pinned(file,expected){
    const bytes=process.env.PINNED_DIR?readFileSync(path.join(process.env.PINNED_DIR,path.basename(file))):execFileSync('curl',['-fsSL','--retry','2','--max-time','60','https://raw.githubusercontent.com/vuejs/vitepress/'+ref+'/'+file]);
    assert.equal(gitBlob(bytes),expected,file);return bytes;
}
async function installed(side,checkout){
    const dir=path.join(temp,side);await mkdir(dir);
    const [archive]=JSON.parse(execFileSync('npm',['pack','--json','--ignore-scripts','--pack-destination',dir],{cwd:checkout,encoding:'utf8'}));
    const tar=path.join(dir,archive.filename);
    await writeFile(path.join(dir,'package.json'),JSON.stringify({name:'title-note-consumer',version:'0.0.0',private:true}));
    execFileSync('npm',['install','--ignore-scripts','--no-audit','--no-fund','--no-package-lock',tar],{cwd:dir});
    result.archives[side]={version:archive.version,files:archive.entryCount,bytes:archive.size,unpacked:archive.unpackedSize,sha256:sha(await readFile(tar))};
    return import(pathToFileURL(path.join(dir,'node_modules/lume-docs/src/index.js')));
}
async function input(name,markdown,options){
    const dir=path.join(temp,name);await mkdir(path.join(dir,'docs'),{recursive:true});
    await writeFile(path.join(dir,'docs','index.md'),markdown);
    return {name,dir,...options};
}
async function inventory(dir){
    const files=(await readdir(dir,{recursive:true,withFileTypes:true})).filter(file=>file.isFile());
    return Object.fromEntries(await Promise.all(files.map(async f=>{const absolute=path.join(f.parentPath,f.name),data=await readFile(absolute);return [path.relative(dir,absolute),{sha256:sha(data),size:data.length}];})));
}
const size=data=>({raw:data.length,gzip:gzipSync(data).length,brotli:brotliCompressSync(data).length});
async function buildOne(side,lib,fixture,base,headingIds){
    const config={...fixture.config,base,headingIds,search:'body'};
    const outDir='dist-'+side,output=path.join(fixture.dir,outDir);
    if(side==='before'&&fixture.broken){
        const errors={};
        for(const [label,call] of [['check',()=>lib.check(config,fixture.dir)],['build',()=>lib.build({...config,outDir},fixture.dir)],['serve',()=>lib.serve(config,fixture.dir,{port:0})]]){
            await assert.rejects(call(),error=>{errors[label]=error.message;return /generated footnote target not found/.test(error.message);});
        }
        result.builds.push({side,fixture:fixture.name,base,headingIds,errors});return null;
    }
    await lib.check(config,fixture.dir,{allLinks:true});await lib.build({...config,outDir},fixture.dir);
    const files=await inventory(output);
    result.builds.push({side,fixture:fixture.name,base,headingIds,files:Object.keys(files).length,reading:size(await readFile(output+'/index.html')),search:size(await readFile(output+'/_search/index.html'))});
    return {config,output,files};
}
async function observe(browser,side,lib,fixture,base,headingIds,built,prerender){
    const handle=await lib.serve(built.config,fixture.dir,{port:0,...(prerender?{prerender:['/']}:{})});
    const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,javaScriptEnabled:false});
    const page=await context.newPage(),idOf=url=>decodeURIComponent(new URL(url,handle.url).hash.slice(1));
    try{
        for(const [url,file] of [[handle.url,'index.html'],[handle.url+'_search/','_search/index.html']]){
            const response=await fetch(url);assert.equal(response.status,200);
            assert.deepEqual(Buffer.from(await response.arrayBuffer()),await readFile(built.output+'/'+file));
        }
        const manifest=JSON.parse(await readFile(built.output+'/manifest.json'));
        assert.equal(manifest[0].title,fixture.title);
        await context.route('**/*',route=>route.request().url().startsWith(new URL(handle.url).origin+'/')?route.continue():route.abort());
        await page.goto(handle.url);
        const refs=await page.locator('[data-footnote-ref]').evaluateAll(xs=>xs.map(x=>({id:x.id,href:x.getAttribute('href'),inTitle:!!x.closest('h1'),described:x.getAttribute('aria-describedby')})));
        assert.equal(refs.filter(x=>x.inTitle).length,fixture.inTitle);
        assert.equal(refs.length,fixture.refs);
        assert.ok(await page.evaluate(()=>{const ids=[...document.querySelectorAll('[id]')].map(x=>x.id);return ids.length===new Set(ids).size&&document.documentElement.scrollWidth<=innerWidth;}));
        const row={side,fixture:fixture.name,base,headingIds,prerender,staticParity:true,jsEnabled:false,title:manifest[0].title,h1:await page.locator('article h1').innerText(),refs,roundTrips:[]};
        if(side==='after'&&fixture.name==='multiple'&&base==='/project/'&&headingIds==='safe'&&prerender&&process.env.PROOF_DIR){
            await mkdir(process.env.PROOF_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.PROOF_DIR,'title-reference.png'),animations:'disabled'});
        }
        for(const ref of refs){
            const target=idOf(ref.href);
            assert.ok(await page.locator('[id]').evaluateAll((xs,id)=>xs.some(x=>x.id===id),ref.described));
            // Locator identity is exact, even for percent-encoded or repeated labels.
            const call=page.locator('[data-footnote-ref]');
            const index=refs.indexOf(ref);
            await call.nth(index).click();
            await page.waitForFunction(expected=>decodeURIComponent(location.hash.slice(1))===expected,target);
            assert.ok(await page.evaluate(id=>!!document.getElementById(id),target));
            if(side==='after'&&fixture.name==='multiple'&&base==='/project/'&&headingIds==='safe'&&prerender&&index===0&&process.env.PROOF_DIR)
                await page.screenshot({path:path.join(process.env.PROOF_DIR,'footnote-target.png'),animations:'disabled'});
            const returnLink=page.locator('[data-footnote-backref]');
            const backIndex=await returnLink.evaluateAll((xs,id)=>xs.findIndex(x=>decodeURIComponent(new URL(x.href).hash.slice(1))===id),ref.id);
            assert.ok(backIndex>=0);await returnLink.nth(backIndex).click();
            await page.waitForFunction(expected=>decodeURIComponent(location.hash.slice(1))===expected,ref.id);
            assert.ok(await page.evaluate(id=>!!document.getElementById(id),ref.id));
            row.roundTrips.push({ref:ref.id,target,back:ref.id});
        }
        if(fixture.alias){
            const old=(headingIds==='safe'?'user-content-':'')+'old-api';
            const href=base+'#'+old;
            await page.locator('a[href="'+href+'"]').click();await page.waitForFunction(expected=>decodeURIComponent(location.hash.slice(1))===expected,old);
            assert.ok(await page.evaluate(id=>document.getElementById(id)?.parentElement?.classList.contains('page-anchor'),old));
            row.alias=old;
        }
        if(side==='after'&&fixture.broken&&!prerender){
            const js=await browser.newContext();
            try{
                const search=await js.newPage();await search.goto(handle.url+'_search/');
                await search.waitForSelector('main[data-lume-search-ready="true"]');
                await search.locator('#search-query').fill(fixture.title);
                await search.waitForFunction(expected=>document.querySelector('#search-results li:not([hidden]) a')?.getAttribute('href')===expected,base);
                row.searchHits=await search.locator('#search-results li:not([hidden]) a').evaluateAll(xs=>xs.map(x=>x.getAttribute('href')));
            }finally{await js.close();}
        }
        result.browser.push(row);
    }finally{await context.close();await handle.close();}
}
try{
    pinned('LICENSE',licenseBlob);
    const excerpt=pinned(source,sourceBlob).toString('utf8').split('\n').slice(117,134).join('\n');
    const multiple='# API[^a] **reference** and [guide](https://example.com)[^a]\n\nBody[^a].\n\n[^a]: Experimental behavior.\n\n[Old heading](#old-api)\n';
    const fixtures=[
        await input('multiple',multiple,{broken:true,title:'API reference and guide',inTitle:2,refs:3,alias:true,config:{headingAliases:{'index.md':{'old-api':'api1-reference-and-guide1'}}}}),
        await input('reference-only','# [^a]\n\n[^a]: Note.\n',{broken:true,title:'index',inTitle:1,refs:1,config:{}}),
        await input('russian-control','# Русское руководство\n\n'+excerpt+'\n',{title:'Русское руководство',inTitle:0,refs:1,config:{lang:'ru'}}),
        await input('russian-adapted','# Русское руководство[^1]\n\n'+excerpt+'\n',{broken:true,title:'Русское руководство',inTitle:1,refs:2,config:{lang:'ru'}}),
        await input('different-title','---\ntitle: Custom title\n---\n\n'+multiple,{title:'Custom title',inTitle:0,refs:3,alias:false,config:{frontmatter:true,headingAliases:{'index.md':{'old-api':'api1-reference-and-guide1'}}}}),
        await input('same-title','---\ntitle: API reference and guide\n---\n\n'+multiple,{broken:false,title:'API reference and guide',inTitle:2,refs:3,config:{frontmatter:true,headingAliases:{'index.md':{'old-api':'api1-reference-and-guide1'}}},oldDifferent:true})
    ];
    const libraries={before:await installed('before',prior),after:await installed('after',here)};
    const browser=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
    result.chromium=browser.version();
    try{
        for(const fixture of fixtures)for(const base of ['/','/project/'])for(const headingIds of ['safe','github']){
            const builds={};
            for(const [side,lib] of Object.entries(libraries)){
                const beforeFixture=side==='before'&&fixture.oldDifferent?{...fixture,inTitle:0}:fixture;
                const built=await buildOne(side,lib,beforeFixture,base,headingIds);builds[side]=built;
                if(built)for(const prerender of [false,true])await observe(browser,side,lib,beforeFixture,base,headingIds,built,prerender);
            }
            if(!fixture.broken&&!fixture.oldDifferent){assert.deepEqual(builds.before.files,builds.after.files);result.controls.push({fixture:fixture.name,base,headingIds,identicalFiles:Object.keys(builds.before.files).length});}
        }
    }finally{await browser.close();}
    const own=path.join(temp,'own');await mkdir(own);
    for(const name of ['content','site','vendor'])await cp(path.join(prior,name),path.join(own,name),{recursive:true});
    const config=(await import(pathToFileURL(path.join(here,'lume.config.mjs')))).default;
    for(const base of ['/','/lume-docs/']){
        for(const [side,lib] of Object.entries(libraries))await lib.build({...config,base,outDir:'dist-'+side},own);
        const old=await inventory(own+'/dist-before'),current=await inventory(own+'/dist-after');assert.deepEqual(old,current);
        result.controls.push({fixture:'frozen-own-site',base,identicalFiles:Object.keys(old).length});
    }
    for(let run=0;run<12;run++){
        const order=run%2?['after','before']:['before','after'],sample={};
        for(const side of order){const start=performance.now(),cpu=process.cpuUsage();await libraries[side].build({...config,base:'/',outDir:'dist-'+side},own);const usage=process.cpuUsage(cpu);sample[side]={wallMs:performance.now()-start,cpuMs:(usage.user+usage.system)/1000};}
        result.timings.push(sample);
    }
    console.log(JSON.stringify(result,null,2));
}finally{await rm(temp,{recursive:true,force:true});}
