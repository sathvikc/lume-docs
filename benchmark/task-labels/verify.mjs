// Compare fresh installed archives on a pinned VitePress task-list excerpt,
// the prior Lume Docs PR checklist, and mixed/RTL author inputs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync, brotliCompressSync } from 'node:zlib';
import { chromium } from 'playwright';

const here=fileURLToPath(new URL('../../',import.meta.url));
const old=process.argv[2];
if(!old)throw Error('Usage: node benchmark/task-labels/verify.mjs OLD_CHECKOUT');
const prior=path.resolve(old),temp=await mkdtemp(path.join(tmpdir(),'lume-task-proof-'));
const ref='82705dd4c47e349ca05fab497283b5fa618f43b7';
const source='docs/en/guide/markdown.md',sourceBlob='860b98652174231d9e445a2e01deb84f22f6d046',licenseBlob='93a897153237ffe428d1b9ad5660a22e9e0b9ca9';
const ownCommit='575b4cbce772a17467f4a46238a7b6761549d238',ownBlob='18b861da5bdf04426bb39ee49aefaa9b89d38b93';
const result={node:process.version,vitepress:{ref,source,sourceBlob,licenseBlob},ownChecklist:{commit:ownCommit,blob:ownBlob},archives:{},comparisons:[],browser:[],timing:[]};
const sha=(data,algo='sha256')=>createHash(algo).update(data).digest('hex');
const gitBlob=data=>sha(Buffer.concat([Buffer.from('blob '+data.length+'\0'),data]),'sha1');
const exec=(command,args,cwd)=>execFileSync(command,args,{cwd,encoding:'utf8'});
function fetchPinned(file,expected){
    const bytes=execFileSync('curl',['-fsSL','--max-time','60','https://raw.githubusercontent.com/vuejs/vitepress/'+ref+'/'+file]);
    assert.equal(gitBlob(bytes),expected,file);return bytes;
}
async function installed(side,checkout){
    const dir=path.join(temp,side);await mkdir(dir);
    const [archive]=JSON.parse(exec('npm',['pack','--json','--ignore-scripts','--pack-destination',dir],checkout));
    const tar=path.join(dir,archive.filename);
    await writeFile(path.join(dir,'package.json'),JSON.stringify({name:'task-label-consumer',version:'0.0.0',private:true}));
    exec('npm',['install','--ignore-scripts','--no-audit','--no-fund','--no-package-lock',tar],dir);
    result.archives[side]={version:archive.version,files:archive.entryCount,bytes:archive.size,unpacked:archive.unpackedSize,sha256:sha(await readFile(tar))};
    return import(pathToFileURL(path.join(dir,'node_modules/lume-docs/src/index.js')));
}
async function input(name,markdown){
    const dir=path.join(temp,name);await mkdir(path.join(dir,'docs'),{recursive:true});
    await writeFile(path.join(dir,'docs','index.md'),markdown);return dir;
}
async function inventory(dir){
    const files=(await readdir(dir,{recursive:true,withFileTypes:true})).filter(file=>file.isFile());
    const pairs=await Promise.all(files.map(async file=>{
        const absolute=path.join(file.parentPath,file.name),data=await readFile(absolute);
        return [path.relative(dir,absolute),{sha256:sha(data),bytes:data.length}];
    }));
    return Object.fromEntries(pairs.sort((a,b)=>a[0].localeCompare(b[0])));
}
const stripNames=html=>html.replace(/<input\b(?:[^>"']|"[^"]*"|'[^']*')*>/g,input=>input.includes('type="checkbox"')?input.replace(/ aria-label="[^"]*"/,''):input);
const size=data=>({raw:data.length,gzip:gzipSync(data).length,brotli:brotliCompressSync(data).length});
async function compare(libraries,fixture,config){
    const outputs={},rows={};
    for(const [side,library] of Object.entries(libraries)){
        const outDir='dist-'+side;await library.build({...config,outDir},fixture.dir);
        outputs[side]=path.join(fixture.dir,outDir);rows[side]=await inventory(outputs[side]);
    }
    assert.deepEqual(Object.keys(rows.before),Object.keys(rows.after));
    const changed=Object.keys(rows.before).filter(file=>rows.before[file].sha256!==rows.after[file].sha256);
    assert.deepEqual(changed,fixture.name==='own-site'?[]:['index.html']);
    const before=await readFile(outputs.before+'/index.html'),after=await readFile(outputs.after+'/index.html');
    assert.equal(stripNames(after.toString('utf8')),before.toString('utf8'));
    result.comparisons.push({input:fixture.name,base:config.base,files:Object.keys(rows.before).length,changed,
        before:size(before),after:size(after),onlyCheckboxNames:true});
    return outputs;
}
async function readBrowser(browser,side,library,fixture,config,output,prerender){
    const handle=await library.serve(config,fixture.dir,{port:0,...(prerender?{prerender:['/']}:{})});
    const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,javaScriptEnabled:false});
    const page=await context.newPage();
    try{
        const origin=new URL(handle.url).origin;
        await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
        const response=await fetch(handle.url);
        assert.equal(response.status,200);
        assert.deepEqual(Buffer.from(await response.arrayBuffer()),await readFile(output+'/index.html'));
        const search=await fetch(handle.url+'_search/');
        assert.deepEqual(Buffer.from(await search.arrayBuffer()),await readFile(output+'/_search/index.html'));
        await page.goto(handle.url);
        const client=await context.newCDPSession(page);
        const {nodes}=await client.send('Accessibility.getFullAXTree');
        // CDP returns AX nodes in tree traversal order, not DOM order when
        // nested list items are present. Match by backend DOM identity.
        const {root}=await client.send('DOM.getDocument');
        const {nodeIds}=await client.send('DOM.querySelectorAll',{nodeId:root.nodeId,selector:'input[type=checkbox]'});
        const ordered=await Promise.all(nodeIds.map(async nodeId=>{
            const {node}=await client.send('DOM.describeNode',{nodeId});
            const ax=nodes.find(candidate=>candidate.backendDOMNodeId===node.backendNodeId&&candidate.role?.value==='checkbox');
            assert.ok(ax,'Every task checkbox must have an exposed AX node');return ax;
        }));
        const boxes=ordered.map(node=>({
            name:node.name?.value,
            checked:node.properties.find(p=>p.name==='checked')?.value?.value,
            disabled:node.properties.find(p=>p.name==='disabled')?.value?.value
        }));
        const expected=fixture.labels.map((label,i)=>({name:side==='after'?label:'',checked:fixture.checked[i]?'true':'false',disabled:true}));
        assert.deepEqual(boxes,expected);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        assert.equal(await page.locator('input[type=checkbox]').count(),fixture.labels.length);
        assert.ok(await page.locator('input[type=checkbox]').evaluateAll(nodes=>nodes.every(n=>n.disabled)));
        assert.equal(await page.locator('script').count(),0);
        const receipt={side,input:fixture.name,base:config.base,prerender,jsEnabled:false,staticParity:true,boxes};
        if(fixture.name==='vitepress'&&config.base==='/project/'&&prerender){
            const png=await page.screenshot({animations:'disabled'});
            receipt.visualSha256=sha(png);
            if(side==='after'&&process.env.PROOF_DIR){
                await mkdir(process.env.PROOF_DIR,{recursive:true});
                await writeFile(path.join(process.env.PROOF_DIR,'vitepress-task-list.png'),png);
            }
        }
        result.browser.push(receipt);
    }finally{await context.close();await handle.close();}
}
try{
    fetchPinned('LICENSE',licenseBlob);
    const all=fetchPinned(source,sourceBlob).toString('utf8'),start=all.indexOf('## Task Lists\n'),end=all.indexOf('\n## Footnotes\n',start);
    assert.ok(start>=0&&end>start);
    const excerpt=all.slice(start,end);
    const vite=await input('vitepress','# VitePress Task Lists\n\n'+excerpt);
    const ownBytes=await readFile(path.join(prior,'.github/pull_request_template.md'));
    assert.equal(gitBlob(ownBytes),ownBlob);
    const checklist=await input('checklist','# Lume Docs review checklist\n\n'+ownBytes.toString('utf8'));
    const mixed=await input('mixed','# المهام\n\n- [ ] أول **مهمة** مع [دليل](https://example.com).\n  - [x] Child `code`.\n- [x] ![図](pixel.png)![二](pixel.png)\n- [ ] ![](pixel.png)\n\n## Loose\n\n- [x] الأول.  \n  الثاني.\n\n  Later paragraph not label.\n\n- [ ] &quot; &lt; &amp; &gt;\n');
    await writeFile(mixed+'/docs/pixel.png',Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aVZkAAAAASUVORK5CYII=','base64'));
    const fixtures=[
        {name:'vitepress',dir:vite,labels:['Write the press release','Update the website'],checked:[false,true]},
        {name:'checklist',dir:checklist,labels:ownBytes.toString('utf8').split('\n').filter(line=>line.startsWith('- [ ] ')).map(line=>line.slice(6).replaceAll('`','').trim()),checked:[false,false,false,false,false]},
        {name:'mixed',dir:mixed,labels:['أول مهمة مع دليل.','Child code.','図 二','','الأول. الثاني.','" < & >'],checked:[false,true,true,false,true,false],lang:'ar',dirLocale:'rtl'}
    ];
    const libraries={before:await installed('before',prior),after:await installed('after',here)};
    const browser=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
    result.chromium=browser.version();
    try{
        for(const fixture of fixtures)for(const base of ['/','/project/']){
            const config={base,search:'body',...(fixture.lang?{lang:fixture.lang,dir:fixture.dirLocale}:{})};
            const outputs=await compare(libraries,fixture,config);
            for(const [side,library] of Object.entries(libraries))for(const prerender of [false,true])await readBrowser(browser,side,library,fixture,config,outputs[side],prerender);
        }
    }finally{await browser.close();}
    const [before,after]=result.browser.filter(item=>item.visualSha256);
    assert.equal(before.visualSha256,after.visualSha256);
    const own=path.join(temp,'own-site');await mkdir(own);
    for(const file of ['content','site','vendor'])await cp(path.join(prior,file),path.join(own,file),{recursive:true});
    // Configuration is unchanged between the two versions. Use identical prior source.
    const ownConfig=(await import(pathToFileURL(path.join(here,'lume.config.mjs')))).default;
    for(const base of ['/','/lume-docs/'])await compare(libraries,{name:'own-site',dir:own},{...ownConfig,base});
    const warm=async(side)=>{
        const start=performance.now(),cpu=process.cpuUsage();await libraries[side].build({...ownConfig,base:'/',outDir:'bench-'+side},own);
        const usage=process.cpuUsage(cpu);return {wallMs:+(performance.now()-start).toFixed(2),cpuMs:+((usage.user+usage.system)/1000).toFixed(2)};
    };
    for(let i=0;i<3;i++){await warm('before');await warm('after');}
    for(let i=0;i<12;i++){const pair={};for(const side of i%2===0?['before','after']:['after','before'])pair[side]=await warm(side);result.timing.push(pair);}
    console.log(JSON.stringify(result,null,2));
}finally{await rm(temp,{recursive:true,force:true});}

