// Test the unmodified fixtures shipped by the exact installed GFM extension.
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
if(!process.argv[2])throw Error('Usage: node benchmark/footnote-heading-scope/verify.mjs OLD_CHECKOUT');
const prior=path.resolve(process.argv[2]),temp=await mkdtemp(path.join(tmpdir(),'lume-note-heading-proof-'));
const ref='df527f58c1cc92f2b212d02e1fe967e02d881ca9',licenseBlob='f4fb31fe44ababc8c433e7d44eca5f8169e27e00';
const blobs={'constructs-in-footnotes-first':'ba18c2dd4f8588dc560a4e586b2520939278d0c3',
    'constructs-in-footnotes-after-blank':'b382b7ef78607caa4034e21836de30c5fb2cd2b8','constructs-in-footnotes-rest':'392d1ed3447bbd1502e2e37f690062dd3a60d8ba'};
const names=Object.keys(blobs).sort(),routes=names.map(x=>'/'+x+'/');
const result={node:process.version,upstream:{version:'2.1.0',ref,licenseBlob,blobs},archives:{},builds:[],browser:[],search:[],controls:[],timings:[]};
const sha=(data,algorithm='sha256')=>createHash(algorithm).update(data).digest('hex');
const gitBlob=data=>sha(Buffer.concat([Buffer.from('blob '+data.length+'\0'),data]),'sha1');
function pinned(file,expected){
    const bytes=process.env.UPSTREAM_CHECKOUT?readFileSync(path.join(process.env.UPSTREAM_CHECKOUT,file)):execFileSync('curl',['-fsSL','--retry','2','--max-time','60','https://raw.githubusercontent.com/micromark/micromark-extension-gfm-footnote/'+ref+'/'+file]);
    assert.equal(gitBlob(bytes),expected,file);return bytes;
}
async function installed(side,checkout){
    const dir=path.join(temp,side);await mkdir(dir);
    const [archive]=JSON.parse(execFileSync('npm',['pack','--json','--ignore-scripts','--pack-destination',dir],{cwd:checkout,encoding:'utf8'}));
    const tar=path.join(dir,archive.filename);
    await writeFile(path.join(dir,'package.json'),JSON.stringify({name:'note-heading-consumer',version:'0.0.0',private:true}));
    execFileSync('npm',['install','--ignore-scripts','--no-audit','--no-fund','--no-package-lock',tar],{cwd:dir});
    result.archives[side]={version:archive.version,files:archive.entryCount,bytes:archive.size,unpacked:archive.unpackedSize,sha256:sha(await readFile(tar))};
    return import(pathToFileURL(path.join(dir,'node_modules/lume-docs/src/index.js')));
}
async function inventory(dir){
    const entries=(await readdir(dir,{recursive:true,withFileTypes:true})).filter(file=>file.isFile());
    return Object.fromEntries(await Promise.all(entries.map(async f=>{const absolute=path.join(f.parentPath,f.name),data=await readFile(absolute);return [path.relative(dir,absolute),{sha256:sha(data),bytes:data.length}];})));
}
const size=data=>({raw:data.length,gzip:gzipSync(data).length,brotli:brotliCompressSync(data).length});
async function buildOne(side,lib,dir,config){
    const outDir='dist-'+side,output=path.join(dir,outDir);
    await lib.check(config,dir,{allLinks:true});await lib.build({...config,outDir},dir);
    const files=await inventory(output),manifest=JSON.parse(await readFile(output+'/manifest.json'));
    for(const name of names){
        const row=manifest.find(x=>x.route==='/'+name+'/');
        assert.equal(row.title,side==='before'?'heading (atx)?':name);
        assert.deepEqual(row.headings.map(x=>x.text),side==='before'?['Footnotes','heading (setext)?']:['Footnotes','heading (atx)?','heading (setext)?']);
    }
    result.builds.push({side,base:config.base,headingIds:config.headingIds,files:Object.keys(files).length,totalBytes:Object.values(files).reduce((n,x)=>n+x.bytes,0),
        reading:size(await readFile(output+'/'+names[1]+'/index.html')),search:size(await readFile(output+'/_search/index.html'))});
    return {output,files};
}
async function observe(browser,side,lib,dir,config,built,prerender){
    const host=await lib.serve(config,dir,{port:0,...(prerender?{prerender:routes}:{})});
    const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,javaScriptEnabled:false});
    const page=await context.newPage(),prefix=config.headingIds==='safe'?'user-content-':'',anchor=prefix+'heading-atx';
    try{
        for(const route of ['/',...routes,'/_search/']){
            const response=await fetch(host.url+route.slice(1));assert.equal(response.status,200);
            assert.deepEqual(Buffer.from(await response.arrayBuffer()),await readFile(built.output+route+'index.html'));
        }
        for(const name of names){
            await page.goto(host.url+name+'/');
            const details=await page.evaluate(anchor=>({
                title:document.title,h1:document.querySelector('article h1').textContent,
                heading:document.getElementById(anchor)?.tagName,headingText:document.getElementById(anchor)?.textContent,
                insideNote:document.getElementById(anchor)?.closest('li[id]')?.id,
                outline:[...document.querySelectorAll('aside a')].map(a=>[a.textContent,a.hash]),
                refs:[...document.querySelectorAll('[data-footnote-ref]')].map(a=>[a.id,a.getAttribute('href')]),
                backrefs:[...document.querySelectorAll('[data-footnote-backref]')].map(a=>[a.getAttribute('href'),a.getAttribute('aria-label')]),
                uniqueIds:new Set([...document.querySelectorAll('[id]')].map(x=>x.id)).size===document.querySelectorAll('[id]').length
            }),anchor);
            assert.equal(details.h1,side==='before'?'heading (atx)?':name);
            assert.equal(details.heading,side==='before'?'DIV':'H2');assert.equal(details.headingText,side==='before'?'':'heading (atx)?');
            assert.equal(details.insideNote,'user-content-user-content-fn-5');
            assert.equal(details.outline.length,side==='before'?2:3);assert.equal(details.refs.length,10);assert.equal(details.backrefs.length,10);assert.ok(details.uniqueIds);
            await page.locator('[data-footnote-ref]').nth(4).click();
            await page.waitForFunction(()=>location.hash==='#user-content-user-content-fn-5');
            if(name==='constructs-in-footnotes-first'&&config.base==='/project/'&&config.headingIds==='safe'&&prerender&&process.env.PROOF_DIR){
                await mkdir(process.env.PROOF_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.PROOF_DIR,side+'-note-five.png'),animations:'disabled'});
            }
            await page.locator('[data-footnote-backref]').nth(4).click();
            await page.waitForFunction(()=>location.hash==='#user-content-user-content-fnref-5');
            result.browser.push({side,base:config.base,headingIds:config.headingIds,prerender,input:name,staticParity:true,jsEnabled:false,details,roundTrip:true});
        }
        const js=await browser.newContext();
        try{
            const queryPage=await js.newPage();await queryPage.goto(host.url+'_search/');
            await queryPage.waitForSelector('main[data-lume-search-ready="true"]');
            await queryPage.locator('#search-query').fill('heading (atx)?');
            const expected=side==='before'?9:3;
            await queryPage.waitForFunction(expected=>document.querySelectorAll('#search-results li:not([hidden])').length===expected,expected);
            const hits=await queryPage.locator('#search-results li:not([hidden]) a').evaluateAll(xs=>xs.map(x=>({text:x.textContent,href:x.getAttribute('href')})));
            const expectedFirst=config.base+names[0]+'/'+(side==='after'?'#'+anchor:'');
            assert.equal(hits[0].href,expectedFirst);
            if(side==='after')assert.deepEqual(hits.map(x=>x.href),names.map(x=>config.base+x+'/#'+anchor));
            await queryPage.locator('#search-results li:not([hidden]) a').first().click();
            await queryPage.waitForURL(url=>url.pathname+url.hash===expectedFirst);
            assert.equal(await queryPage.locator('[id="'+anchor+'"]').evaluate(x=>x.tagName),side==='before'?'DIV':'H2');
            result.search.push({side,base:config.base,headingIds:config.headingIds,prerender,hits,firstActivated:expectedFirst});
        }finally{await js.close();}
    }finally{await context.close();await host.close();}
}
try{
    pinned('license',licenseBlob);
    const actual=path.join(temp,'actual');await mkdir(actual+'/docs',{recursive:true});await writeFile(actual+'/docs/index.md','# Guide\n');
    for(const name of names)await writeFile(actual+'/docs/'+name+'.md',pinned('test/fixtures/'+name+'.md',blobs[name]));
    const control=path.join(temp,'control');await mkdir(control+'/docs',{recursive:true});await writeFile(control+'/docs/index.md','# Author title[^a]\n\nCall[^a].\n\n[^a]: # Note heading\n');
    const libraries={before:await installed('before',prior),after:await installed('after',here)};
    const browser=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
    result.chromium=browser.version();
    try{
        for(const base of ['/','/project/'])for(const headingIds of ['safe','github']){
            const config={base,headingIds,search:'body'},outputs={};
            for(const [side,lib] of Object.entries(libraries)){
                outputs[side]=await buildOne(side,lib,actual,config);
                for(const prerender of [false,true])await observe(browser,side,lib,actual,config,outputs[side],prerender);
            }
            assert.deepEqual(Object.keys(outputs.before.files).sort(),Object.keys(outputs.after.files).sort());
            const changed=Object.keys(outputs.before.files).filter(file=>outputs.before.files[file].sha256!==outputs.after.files[file].sha256).sort();
            // The entry page also has corrected navigation and pager titles.
            assert.deepEqual(changed,['_search/index.html',...names.map(name=>name+'/index.html'),'index.html','manifest.json'].sort());
            result.controls.push({fixture:'actual',base,headingIds,changed,otherFilesUnchanged:true});
            for(const [side,lib] of Object.entries(libraries))await lib.build({...config,lang:'ar',dir:'rtl',messages:{footnotes:'الحواشي',footnoteBack:'مرجع {count}'},outDir:'dist-'+side},control);
            const old=await inventory(control+'/dist-before');assert.deepEqual(old,await inventory(control+'/dist-after'));
            result.controls.push({fixture:'authored-title-rtl',base,headingIds,identicalFiles:Object.keys(old).length});
        }
    }finally{await browser.close();}
    for(const before of result.browser.filter(x=>x.side==='before')){
        const after=result.browser.find(x=>x.side==='after'&&x.base===before.base&&x.headingIds===before.headingIds&&x.prerender===before.prerender&&x.input===before.input);
        assert.deepEqual(before.details.refs,after.details.refs);assert.deepEqual(before.details.backrefs,after.details.backrefs);
    }
    const own=path.join(temp,'own');await mkdir(own);
    for(const name of ['content','site','vendor'])await cp(path.join(prior,name),path.join(own,name),{recursive:true});
    const config=(await import(pathToFileURL(path.join(here,'lume.config.mjs')))).default;
    for(const base of ['/','/lume-docs/']){
        for(const [side,lib] of Object.entries(libraries))await lib.build({...config,base,outDir:'dist-'+side},own);
        const old=await inventory(own+'/dist-before');assert.deepEqual(old,await inventory(own+'/dist-after'));
        result.controls.push({fixture:'frozen-own-site',base,identicalFiles:Object.keys(old).length});
    }
    for(let run=0;run<12;run++){
        const order=run%2?['after','before']:['before','after'],sample={};
        for(const side of order){const start=performance.now(),cpu=process.cpuUsage();await libraries[side].build({...config,base:'/',outDir:'dist-'+side},own);const usage=process.cpuUsage(cpu);sample[side]={wallMs:performance.now()-start,cpuMs:(usage.user+usage.system)/1000};}
        result.timings.push(sample);
    }
    console.log(JSON.stringify(result,null,2));
}finally{await rm(temp,{recursive:true,force:true});}
