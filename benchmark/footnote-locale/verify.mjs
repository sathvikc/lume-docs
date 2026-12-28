// Actual installed packages, fixed VitePress Russian Markdown and browser
// accessibility names. Supply the exact prior checkout (0.44.11).
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {cp,mkdir,mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {gzipSync,brotliCompressSync} from 'node:zlib';
import {chromium} from 'playwright';
import {performance} from 'node:perf_hooks';

const here=fileURLToPath(new URL('../../',import.meta.url));
if(!process.argv[2])throw Error('Usage: node benchmark/footnote-locale/verify.mjs OLD_CHECKOUT');
const prior=path.resolve(process.argv[2]),temp=await mkdtemp(path.join(tmpdir(),'lume-footnotes-proof-'));
const ref='82705dd4c47e349ca05fab497283b5fa618f43b7',source='docs/ru/guide/markdown.md',sourceBlob='8bb7f161d0656d87010f6344d39932700c85411e',licenseBlob='93a897153237ffe428d1b9ad5660a22e9e0b9ca9';
const sha=(data,algorithm='sha256')=>createHash(algorithm).update(data).digest('hex');
const gitBlob=data=>sha(Buffer.concat([Buffer.from('blob '+data.length+'\0'),data]),'sha1');
const result={node:process.version,vitepress:{ref,source,sourceBlob,licenseBlob},archives:{},comparisons:[],browser:[],timings:[]};
function pinned(file,expected){
    const bytes=process.env.PINNED_DIR?readFileSync(path.join(process.env.PINNED_DIR,path.basename(file))):execFileSync('curl',['-fsSL','--retry','2','--max-time','60','https://raw.githubusercontent.com/vuejs/vitepress/'+ref+'/'+file]);
    assert.equal(gitBlob(bytes),expected,file);return bytes;
}
async function installed(side,checkout){
    const dir=path.join(temp,side);await mkdir(dir);
    const [archive]=JSON.parse(execFileSync('npm',['pack','--json','--ignore-scripts','--pack-destination',dir],{cwd:checkout,encoding:'utf8'}));
    const tar=path.join(dir,archive.filename);
    await writeFile(path.join(dir,'package.json'),JSON.stringify({name:'footnote-consumer',version:'0.0.0',private:true}));
    execFileSync('npm',['install','--ignore-scripts','--no-audit','--no-fund','--no-package-lock',tar],{cwd:dir});
    result.archives[side]={version:archive.version,files:archive.entryCount,bytes:archive.size,unpacked:archive.unpackedSize,sha256:sha(await readFile(tar))};
    return import(pathToFileURL(path.join(dir,'node_modules/lume-docs/src/index.js')));
}
async function input(name,markdown,options){
    const dir=path.join(temp,name);await mkdir(path.join(dir,'docs'),{recursive:true});
    await writeFile(path.join(dir,'docs','index.md'),markdown);return {name,dir,...options};
}
async function inventory(dir){
    const files=(await readdir(dir,{recursive:true,withFileTypes:true})).filter(file=>file.isFile());
    return Object.fromEntries(await Promise.all(files.map(async f=>{const absolute=path.join(f.parentPath,f.name);return [path.relative(dir,absolute),sha(await readFile(absolute))];})));
}
const size=data=>({raw:data.length,gzip:gzipSync(data).length,brotli:brotliCompressSync(data).length});
const stripLanguage=html=>html.replace(/(<h2[^>]*id="(?:user-content-)?footnote-label"[^>]*|<a[^>]*data-footnote-backref[^>]*|<a href="#(?:user-content-)?footnote-label"[^>]*|<span lang="en" dir="ltr">› Footnotes<\/span)/g,x=>x.replace(' lang="en" dir="ltr"',''));
async function buildFixture(fixture,base,libraries){
    const outputs={},contents={},hashes={};
    for(const [side,lib] of Object.entries(libraries)){
        const config={base,search:'body',lang:fixture.lang,dir:fixture.direction,headingIds:fixture.headingIds,...(fixture.messages?{messages:side==='after'?fixture.messages:{}}:{})};
        const outDir='dist-'+side,output=path.join(fixture.dir,outDir);
        await lib.build({...config,outDir},fixture.dir);
        outputs[side]={config,output};hashes[side]=await inventory(output);
        contents[side]={reading:await readFile(output+'/index.html'),search:await readFile(output+'/_search/index.html')};
    }
    assert.deepEqual(Object.keys(hashes.before).sort(),Object.keys(hashes.after).sort());
    const changed=Object.keys(hashes.before).filter(x=>hashes.before[x]!==hashes.after[x]).sort();
    if(fixture.name==='english')assert.deepEqual(changed,[]);
    else if(!fixture.messages){
        assert.deepEqual(changed,['_search/index.html','index.html']);
        for(const key of ['reading','search'])assert.equal(stripLanguage(contents.after[key].toString()),contents.before[key].toString());
    }
    result.comparisons.push({fixture:fixture.name,base,files:Object.keys(hashes.before).length,changed,
        reading:{before:size(contents.before.reading),after:size(contents.after.reading)},search:{before:size(contents.before.search),after:size(contents.after.search)}});
    return outputs;
}
async function observe(browser,side,library,fixture,base,output,prerender){
    const {config,output:dir}=output,handle=await library.serve(config,fixture.dir,{port:0,...(prerender?{prerender:['/']}:{})});
    const context=await browser.newContext({viewport:{width:390,height:844},javaScriptEnabled:false,deviceScaleFactor:1});
    const page=await context.newPage();
    try {
        for(const [url,file] of [[handle.url,'index.html'],[handle.url+'_search/','_search/index.html']]){
            const response=await fetch(url);assert.equal(response.status,200);
            assert.deepEqual(Buffer.from(await response.arrayBuffer()),await readFile(path.join(dir,file)));
        }
        await context.route('**/*',route=>route.request().url().startsWith(new URL(handle.url).origin+'/')?route.continue():route.abort());
        await page.goto(handle.url);
        const id=fixture.headingIds==='github'?'footnote-label':'user-content-footnote-label';
        const selector='section[data-footnotes] h2,[data-footnote-backref],a[href="#'+id+'"]';
        const details=await page.locator(selector).evaluateAll(xs=>xs.map(x=>({tag:x.tagName,text:x.textContent,aria:x.getAttribute('aria-label'),lang:x.closest('[lang]')?.lang,dir:x.closest('[dir]')?.dir??null,href:x.getAttribute('href')})));
        const client=await context.newCDPSession(page),{nodes}=await client.send('Accessibility.getFullAXTree'),{root}=await client.send('DOM.getDocument');
        const {nodeIds}=await client.send('DOM.querySelectorAll',{nodeId:root.nodeId,selector});
        const names=await Promise.all(nodeIds.map(async nodeId=>{
            const {node}=await client.send('DOM.describeNode',{nodeId});
            const ax=nodes.find(n=>n.backendDOMNodeId===node.backendNodeId&&['heading','link'].includes(n.role?.value));
            assert.ok(ax);return ax.name?.value;
        }));
        const custom=side==='after'&&fixture.messages,expectedHeading=custom?custom.footnotes:'Footnotes',expectedNames=[expectedHeading,...fixture.counts.map(count=>custom?custom.footnoteBack.replace('{count}',count):'Back to reference '+count),expectedHeading];
        // Outline link follows article content in document order.
        assert.deepEqual(names,expectedNames);
        const fallback=side==='after'&&!custom&&fixture.lang!=='en';
        for(const item of details){assert.equal(item.lang,fallback?'en':fixture.lang);if(fallback)assert.equal(item.dir,'ltr');else if(fixture.direction)assert.equal(item.dir,fixture.direction);}
        assert.ok(await page.locator('[data-footnote-ref]').evaluateAll(xs=>xs.every(x=>document.getElementById(x.getAttribute('aria-describedby'))&&document.getElementById(decodeURIComponent(new URL(x.href).hash.slice(1))))));
        assert.ok(await page.locator('[data-footnote-backref]').evaluateAll(xs=>xs.every(x=>document.getElementById(decodeURIComponent(new URL(x.href).hash.slice(1))))));
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        const row={side,fixture:fixture.name,base,prerender,staticParity:true,jsEnabled:false,names,details};
        if(fixture.name==='vitepress'&&base==='/project/'&&prerender){
            const png=await page.screenshot({animations:'disabled',fullPage:true});row.screenshotSha256=sha(png);
            if(process.env.PROOF_DIR){await mkdir(process.env.PROOF_DIR,{recursive:true});await writeFile(path.join(process.env.PROOF_DIR,side+'-russian-footnotes.png'),png);}
        }
        await page.goto(handle.url+'_search/');
        const suffix=await page.locator('#search-results a[href$="#'+id+'"] span').evaluate(x=>({text:x.textContent,lang:x.closest('[lang]')?.lang,dir:x.closest('[dir]')?.dir??null}));
        assert.equal(suffix.text,'› '+expectedHeading);assert.equal(suffix.lang,fallback?'en':fixture.lang);row.search=suffix;
        if(!prerender){
            const js=await browser.newContext();
            try{
                const searchPage=await js.newPage();
                await searchPage.goto(handle.url+'_search/');
                await searchPage.waitForSelector('main[data-lume-search-ready="true"]');
                const input=searchPage.locator('#search-query');
                await input.fill(expectedHeading);
                await searchPage.waitForFunction(()=>document.querySelector('#search-results li:not([hidden])'));
                const hits=await searchPage.locator('#search-results li:not([hidden]) a').evaluateAll(xs=>xs.map(x=>x.getAttribute('href')));
                assert.ok(hits.includes(base+'#'+id));row.searchHits=hits;
            }finally{await js.close();}
        }
        result.browser.push(row);
    }finally{await context.close();await handle.close();}
}
try{
    pinned('LICENSE',licenseBlob);
    const lines=pinned(source,sourceBlob).toString('utf8').split('\n');
    const excerpt=lines.slice(117,134).join('\n');
    const markdown='# Guide\n\n## Footnotes\n\nFirst[^a], again[^a], next[^9].\n\n[^a]: Alpha.\n\n[^9]: Beta.\n';
    const fixtures=[
        await input('vitepress','# Русское руководство\n\n'+excerpt+'\n',{lang:'ru',counts:['1']}),
        await input('rtl',markdown,{lang:'ar',direction:'rtl',headingIds:'github',counts:['1','1-2','2']}),
        await input('translated',markdown,{lang:'ar',direction:'rtl',headingIds:'github',counts:['1','1-2','2'],messages:{footnotes:'الحواشي',footnoteBack:'العودة إلى المرجع {count}'}}),
        await input('english',markdown,{lang:'en',counts:['1','1-2','2']})
    ];
    const libraries={before:await installed('before',prior),after:await installed('after',here)};
    const browser=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
    result.chromium=browser.version();
    try {
        for(const fixture of fixtures)for(const base of ['/','/project/']){
            const outputs=await buildFixture(fixture,base,libraries);
            for(const [side,library] of Object.entries(libraries))for(const prerender of [false,true])await observe(browser,side,library,fixture,base,outputs[side],prerender);
        }
    }finally{await browser.close();}
    for(const before of result.browser.filter(row=>row.side==='before')){
        const after=result.browser.find(row=>row.side==='after'&&row.fixture===before.fixture&&row.base===before.base&&row.prerender===before.prerender);
        assert.deepEqual(before.details.map(x=>x.href),after.details.map(x=>x.href));
        if(before.fixture!=='translated'){
            assert.deepEqual(before.names,after.names);
            assert.deepEqual(before.searchHits,after.searchHits);
        }
        if(before.screenshotSha256)assert.equal(before.screenshotSha256,after.screenshotSha256);
    }
    // Same frozen source, same configuration: compare warm build time and
    // generated files independently from release-note changes.
    const own=path.join(temp,'own');await mkdir(own);
    for(const name of ['content','site','vendor'])await cp(path.join(prior,name),path.join(own,name),{recursive:true});
    const config=(await import(pathToFileURL(path.join(here,'lume.config.mjs')))).default;
    for(const base of ['/','/lume-docs/']){
        for(const [side,lib] of Object.entries(libraries))await lib.build({...config,base,outDir:'dist-'+side},own);
        assert.deepEqual(await inventory(own+'/dist-before'),await inventory(own+'/dist-after'));
    }
    for(let run=0;run<12;run++){
        const order=run%2?['after','before']:['before','after'],sample={};
        for(const side of order){const start=performance.now(),cpu=process.cpuUsage();await libraries[side].build({...config,base:'/',outDir:'dist-'+side},own);const usage=process.cpuUsage(cpu);sample[side]={wallMs:performance.now()-start,cpuMs:(usage.user+usage.system)/1000};}
        result.timings.push(sample);
    }
    console.log(JSON.stringify(result,null,2));
}finally{await rm(temp,{recursive:true,force:true});}
