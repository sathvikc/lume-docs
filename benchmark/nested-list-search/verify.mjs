// Run with the exact 0.44.9 checkout as argument; uses fresh installed archives.
// The public Node.js source and license are downloaded temporarily and verified.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync, brotliCompressSync } from 'node:zlib';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../../', import.meta.url));
const old = process.argv[2];
if (!old) throw Error('Usage: node benchmark/nested-list-search/verify.mjs OLD_CHECKOUT');
const prior = path.resolve(old);
const temp = await mkdtemp(path.join(tmpdir(), 'lume-list-search-'));
const sourceCommit = 'def0bdf8abee441cfcbf793a8dc24a6f3b899573';
const release = 'https://nodejs.org/download/release/v24.13.0/docs/api/';
const source = 'doc/api/permissions.md';
const sourceBlob = '343a8c332a1298a958c1eac4ebf1b80917f25453';
const licenseBlob = '4b18b2e40ac6066e2247a5222ea7539dc569b22d';
const query = 'following features will be restricted';
const heading = '#user-content-permission-model-constraints';
const proof = process.env.PROOF_DIR;
const result = { node:process.version, sourceCommit, source, sourceBlob, licenseBlob, adaptedDefinitions:0, archives:{}, comparisons:[], browser:[], timing:[] };
const sha = (data, algo='sha256') => createHash(algo).update(data).digest('hex');
const gitBlob = data => sha(Buffer.concat([Buffer.from('blob '+data.length+'\0'),data]),'sha1');
const exec = (command,args,cwd) => execFileSync(command,args,{cwd,encoding:'utf8'});
function fetchPinned(file, hash) {
    const bytes = execFileSync('curl',['-fsSL','--max-time','60','https://raw.githubusercontent.com/nodejs/node/'+sourceCommit+'/'+file]);
    assert.equal(gitBlob(bytes),hash,file);
    return bytes;
}
async function installed(side, checkout){
    const consumer=path.join(temp,side);
    await mkdir(consumer);
    const [archive]=JSON.parse(exec('npm',['pack','--json','--ignore-scripts','--pack-destination',consumer],checkout));
    const archivePath=path.join(consumer,archive.filename);
    await writeFile(path.join(consumer,'package.json'),JSON.stringify({name:'lume-list-consumer',private:true,version:'0.0.0'}));
    exec('npm',['install','--ignore-scripts','--no-audit','--no-fund','--no-package-lock',archivePath],consumer);
    const entry=path.join(consumer,'node_modules/lume-docs/src/index.js');
    result.archives[side]={ version:archive.version, files:archive.entryCount, bytes:archive.size, unpacked:archive.unpackedSize, sha256:sha(await readFile(archivePath)) };
    return import(pathToFileURL(entry));
}
async function inventory(directory){
    const files=(await readdir(directory,{recursive:true,withFileTypes:true})).filter(x=>x.isFile());
    const pairs=await Promise.all(files.map(async file=>{
        const absolute=path.join(file.parentPath,file.name), bytes=await readFile(absolute);
        return [path.relative(directory,absolute),{sha256:sha(bytes), bytes:bytes.length,gzip:gzipSync(bytes).length,brotli:brotliCompressSync(bytes).length}];
    }));
    return Object.fromEntries(pairs.sort((a,b)=>a[0].localeCompare(b[0])));
}
async function compare(libraries, directory, config, input){
    const outputs={};const rows={};
    for(const [side,library] of Object.entries(libraries)){
        const outDir='dist-'+side;
        await library.build({...config,outDir},directory);
        outputs[side]=path.join(directory,outDir);
        rows[side]=await inventory(outputs[side]);
    }
    assert.deepEqual(Object.keys(rows.after),Object.keys(rows.before));
    const changed=Object.keys(rows.before).filter(file=>rows.before[file].sha256!==rows.after[file].sha256);
    assert.ok(changed.every(file=>file==='_search/index.html'),JSON.stringify(changed));
    if(config.search===true)assert.deepEqual(changed,[]);
    if(input==='node'&&config.search!==true)assert.deepEqual(changed,['_search/index.html']);
    result.comparisons.push({input,base:config.base,search:config.search,total:Object.keys(rows.after).length,changed,
        before:rows.before['_search/index.html'],after:rows.after['_search/index.html']});
    return outputs;
}
async function verifyPage(browser,library,side,config,directory,output){
    const server=await library.serve(config,directory,{port:0,prerender:['/']});
    const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});
    try{
        const origin=new URL(server.url).origin;
        const errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
        for(const [route,file] of [['','index.html'],['_search/','_search/index.html']]){
            const response=await fetch(server.url+route);
            assert.equal(response.status,200);
            assert.deepEqual(Buffer.from(await response.arrayBuffer()),await readFile(path.join(output,file)));
        }
        await page.goto(server.url+'_search/');
        const input=page.getByRole('searchbox');
        await input.fill(query);
        const found=page.locator('#search-results li:visible a');
        const expected=side==='after'&&config.search!==true?[config.base+heading]:[];
        await page.waitForFunction(expectedCount=>document.querySelectorAll('#search-results li:not([hidden])').length===expectedCount,expected.length);
        assert.deepEqual(await found.evaluateAll(links=>links.map(link=>link.getAttribute('href'))),expected);
        assert.equal(await page.locator('#search-status').getAttribute('role'),'status');
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        if(proof&&config.base==='/project/'&&config.search==='body'){
            await mkdir(proof,{recursive:true});
            await page.screenshot({path:path.join(proof,'node-search-'+side+'.png'),animations:'disabled'});
        }
        if(expected.length){
            await found.click();
            await page.waitForURL('**/'+heading);
            assert.equal(await page.locator(heading).textContent(),'Permission Model constraints');
            await page.goBack();
            await page.waitForFunction(value=>document.getElementById('search-query')?.value===value,query);
        }
        // A child item remains independently searchable, never joined to the lead.
        await input.fill('Native modules');
        await page.waitForFunction(count=>document.querySelectorAll('#search-results li:not([hidden])').length===count,config.search===true?0:1);
        assert.deepEqual(await found.evaluateAll(links=>links.map(link=>link.getAttribute('href'))),config.search===true?[]:[config.base+heading]);
        await input.fill('following features will be restricted Native modules');
        await page.waitForFunction(()=>document.querySelectorAll('#search-results li:not([hidden])').length===0);
        assert.deepEqual(await found.evaluateAll(links=>links.map(link=>link.getAttribute('href'))),[]);
        assert.deepEqual(errors,[]);
        result.browser.push({side,base:config.base,search:config.search,rootAndSearchEqualStatic:true,query,targets:expected,childIndependent:true,noCrossBlock:true,errors:errors.length});
    }finally{await page.close();await server.close();}
}
try{
    const licenses=fetchPinned('LICENSE',licenseBlob);
    assert.ok(licenses.length>0);
    const markdown=fetchPinned(source,sourceBlob).toString('utf8');
    // This selected source uses eight relative API definitions; other source text is unchanged.
    const content=markdown.replace(/^(\[[^\]\n]+\]: )([a-z]+)\.md(?=#)/gm,(_,prefix,file)=>{
        result.adaptedDefinitions++;
        return prefix+release+file+'.html';
    });
    assert.equal(result.adaptedDefinitions,8);
    const fixture=path.join(temp,'node');
    await mkdir(path.join(fixture,'docs'),{recursive:true});
    await writeFile(path.join(fixture,'docs','index.md'),content);
    const libraries={before:await installed('before',prior),after:await installed('after',root)};
    const browser=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
    result.chromium=browser.version();
    try{
        for(const base of ['/','/project/'])for(const search of [true,'body','body-words']){
            const config={base,search};
            const outputs=await compare(libraries,fixture,config,'node');
            for(const [side,library] of Object.entries(libraries))await verifyPage(browser,library,side,config,fixture,outputs[side]);
        }
    }finally{await browser.close();}
    const own=path.join(temp,'own');
    await mkdir(own);
    for(const file of ['content','site','vendor'])await cp(path.join(prior,file),path.join(own,file),{recursive:true});
    const ownConfig=(await import(pathToFileURL(path.join(prior,'lume.config.mjs')))).default;
    for(const base of ['/','/lume-docs/'])await compare(libraries,own,{...ownConfig,base},'own-baseline-content');

    const run=async(library,dir)=>{
        const start=performance.now(),cpu=process.cpuUsage();
        await library.build({...ownConfig,base:'/',outDir:dir},own);
        const usage=process.cpuUsage(cpu);
        return {wallMs:+(performance.now()-start).toFixed(2),cpuMs:+((usage.user+usage.system)/1000).toFixed(2)};
    };
    for(let i=0;i<3;i++){await run(libraries.before,'before-time');await run(libraries.after,'after-time');}
    for(let i=0;i<12;i++){
        const pair={};
        for(const side of i%2===0?['before','after']:['after','before'])pair[side]=await run(libraries[side],side+'-time');
        result.timing.push(pair);
    }
    console.log(JSON.stringify(result,null,2));
}finally{await rm(temp,{recursive:true,force:true});}

