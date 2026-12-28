// Verify the current Docs archive against an exact, byte-identical mirror of
// its used renderer closure from the independently reviewed SSR 0.13.0 archive.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync,spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {cp,mkdir,mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {gzipSync,brotliCompressSync} from 'node:zlib';
import {chromium} from 'playwright';

const docs=fileURLToPath(new URL('../../',import.meta.url));
if(!process.argv[2])throw Error('Usage: node benchmark/ssr-013-closure/verify.mjs SSR_CHECKOUT');
const ssr=path.resolve(process.argv[2]),temp=await mkdtemp(path.join(tmpdir(),'lume-ssr013-proof-'));
const docsCommit='546b8f3ebd8810803b3abc895215b5a1cfd00afc',ssrCommit='47b0a704dc20189ae0a6d22998c48fc2864fff6a';
const expectedDocsHash='5e5870b082861c0880bb5719b3f24f6e5519793f9935603a60d3f609139b12d6',expectedSSRHash='7ddaaf3fb79bf883b2b3735f51b668e70aa6324fe3c42643265ba9677bc8ac09';
const sha=data=>createHash('sha256').update(data).digest('hex');
const git=(cwd,...args)=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8'}).trim();
const result={node:process.version,docsCommit,ssrCommit,archives:{},closure:{},fixtures:[],browser:[],http:[]};
async function archive(name,root,expected){
    const dir=path.join(temp,name+'-pack');await mkdir(dir);
    const [meta]=JSON.parse(execFileSync('npm',['pack','--json','--ignore-scripts','--pack-destination',dir],{cwd:root,encoding:'utf8'}));
    const file=path.join(dir,meta.filename),hash=sha(await readFile(file));
    assert.equal(hash,expected);result.archives[name]={version:meta.version,bytes:meta.size,unpacked:meta.unpackedSize,files:meta.entryCount,sha256:hash};
    return {file,dir};
}
async function installed(side,archive){
    const dir=path.join(temp,side);await mkdir(dir);
    await writeFile(dir+'/package.json',JSON.stringify({name:'renderer-closure-proof',version:'0.0.0',private:true}));
    execFileSync('npm',['install','--ignore-scripts','--no-audit','--no-fund','--no-package-lock',archive],{cwd:dir});
    return dir+'/node_modules/lume-docs';
}
async function inventory(dir){
    const entries=(await readdir(dir,{recursive:true,withFileTypes:true})).filter(file=>file.isFile());
    const pairs=await Promise.all(entries.map(async f=>{const absolute=path.join(f.parentPath,f.name),data=await readFile(absolute);return [path.relative(dir,absolute),{sha256:sha(data),bytes:data.length}];}));
    return Object.fromEntries(pairs.sort((a,b)=>a[0].localeCompare(b[0])));
}
const hashInventory=files=>sha(JSON.stringify(files));
const routeFor=file=>file==='index.html'?'':file.endsWith('/index.html')?file.slice(0,-'index.html'.length):file;
async function preview(cli,fixture,base,outDir){
    const port=await new Promise((resolve,reject)=>{const reservation=createServer();reservation.once('error',reject);reservation.listen(0,'127.0.0.1',()=>{const port=reservation.address().port;reservation.close(()=>resolve(port));});});
    await writeFile(fixture.dir+'/lume.config.mjs','import config from '+JSON.stringify(pathToFileURL(fixture.configFile).href)+';\nexport default {...config,base:'+JSON.stringify(base)+',outDir:'+JSON.stringify(outDir)+'};\n');
    const child=spawn(process.execPath,[cli,'preview',String(port)],{cwd:fixture.dir,stdio:['ignore','pipe','pipe']});
    try{
        await new Promise((resolve,reject)=>{
            let log='';const timer=setTimeout(()=>reject(Error('Preview startup timeout '+log)),15000);
            child.stdout.on('data',chunk=>{log+=chunk;if(log.includes('Preview: ')){clearTimeout(timer);resolve();}});
            child.stderr.on('data',chunk=>{log+=chunk;});child.once('error',error=>{clearTimeout(timer);reject(error);});
            child.once('exit',code=>{clearTimeout(timer);reject(Error('Preview exited '+code+' '+log));});
        });
    }catch(error){child.kill();throw error;}
    return {url:'http://127.0.0.1:'+port+base,close:async()=>{child.kill();await new Promise(resolve=>child.once('exit',resolve));}};
}
async function http(mode,host,files,output){
    const types={};let pairs=0;
    for(const file of Object.keys(files).filter(file=>!file.startsWith('.'))){
        const url=host.url+routeFor(file),expected=file==='404.html'&&mode!=='preview'?404:200;
        const get=await fetch(url),head=await fetch(url,{method:'HEAD'});
        assert.equal(get.status,expected,file);assert.equal(head.status,expected,file);
        assert.equal(get.headers.get('content-type'),head.headers.get('content-type'),file);
        assert.equal(get.headers.get('x-content-type-options'),'nosniff',file);
        assert.equal(head.headers.get('x-content-type-options'),'nosniff',file);
        assert.equal((await head.arrayBuffer()).byteLength,0,file);
        assert.deepEqual(Buffer.from(await get.arrayBuffer()),await readFile(output+'/'+file),file);
        types[file]=[get.status,get.headers.get('content-type')];pairs++;
    }
    const missing=await fetch(host.url+'not-a-real-doc/');
    assert.equal(missing.status,404);assert.deepEqual(Buffer.from(await missing.arrayBuffer()),await readFile(output+'/404.html'));
    return {pairs,types:sha(JSON.stringify(types))};
}
async function browserCheck(browser,host,fixture){
    const reading=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844},deviceScaleFactor:1});
    let title,screenshot;
    try{
        const page=await reading.newPage();await page.goto(host.url+fixture.reading.slice(1));
        title=await page.locator('article h1').innerText();
        assert.ok(title);assert.ok(await page.locator('article').count());
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        screenshot=sha(await page.screenshot({animations:'disabled'}));
    }finally{await reading.close();}
    const js=await browser.newContext();
    try{
        const page=await js.newPage();await page.goto(host.url+'_search/');
        await page.waitForSelector('main[data-lume-search-ready="true"]');await page.locator('#search-query').fill(fixture.query);
        await page.waitForFunction(()=>document.getElementById('search-query').value.length>0&&document.querySelectorAll('#search-results li:not([hidden])').length>0&&document.querySelector('#search-results li[hidden]'));
        const hits=await page.locator('#search-results li:not([hidden]) a').evaluateAll(xs=>xs.map(x=>[x.textContent,x.getAttribute('href')]));
        await page.locator('#search-results li:not([hidden]) a').first().click();await page.waitForURL(url=>url.pathname+url.hash===hits[0][1]);
        return {title,screenshot,hits,activated:hits[0][1]};
    }finally{await js.close();}
}
try{
    // The current Docs package may later acquire evidence-only commits, but
    // pack identity, not a mutable branch name, is the required input.
    assert.equal(git(ssr,'rev-parse','HEAD'),ssrCommit);
    result.docsCheckout=git(docs,'rev-parse','HEAD');
    const docsPack=await archive('docs',docs,expectedDocsHash),ssrPack=await archive('ssr',ssr,expectedSSRHash);
    execFileSync('tar',['-xzf',ssrPack.file,'-C',ssrPack.dir]);
    const current=await installed('current',docsPack.file),mirror=await installed('mirror',docsPack.file);
    const provenance=JSON.parse(await readFile(current+'/vendor/ssr/provenance.json'));
    assert.equal(provenance.version,'0.11.2');result.currentProvenance=provenance;
    const upstreamManifest=JSON.parse(await readFile(ssrPack.dir+'/package/package.json'));
    for(const [name,file] of Object.entries(provenance.exports))assert.equal(upstreamManifest.exports[name].default,'./'+file);
    for(const [file,expected] of Object.entries(provenance.sha256)){
        const existing=await readFile(current+'/vendor/ssr/'+file),newer=await readFile(ssrPack.dir+'/package/'+file);
        assert.equal(sha(existing),expected);assert.deepEqual(newer,existing);
        result.closure[file]={sha256:sha(newer),bytes:newer.length};
        // This is an isolated installed-package mirror, not a repository pin.
        await writeFile(mirror+'/vendor/ssr/'+file,newer);
    }
    const originalInventory=await inventory(current),mirrorInventory=await inventory(mirror);
    assert.deepEqual(originalInventory,mirrorInventory);
    result.installedPackage={files:Object.keys(originalInventory).length,inventorySha256:hashInventory(originalInventory),byteIdentical:true};
    assert.ok(result.closure['src/core/render.js']); // public render export
    const packages={current,mirror},libs={};
    for(const [side,root] of Object.entries(packages))libs[side]=await import(pathToFileURL(root+'/src/index.js'));
    const own=path.join(temp,'own');await mkdir(own);
    for(const file of ['content','site','vendor'])await cp(docs+'/'+file,own+'/'+file,{recursive:true});
    execFileSync(process.execPath,['site/prepare.mjs'],{cwd:ssr});
    assert.equal(git(ssr,'status','--porcelain','--untracked-files=no'),'');
    const external=path.join(temp,'external');await mkdir(external);
    for(const file of ['generated-content','theme.css'])await cp(ssr+'/site/'+file,external+'/'+file,{recursive:true});
    const fixtures=[{name:'own',dir:own,configFile:docs+'/lume.config.mjs',reading:'/guide/writing/',query:'Footnotes',mount:'/lume-docs/'},
        {name:'ssr-site',dir:external,configFile:ssr+'/site/lume.config.mjs',reading:'/docs/api-elements/',query:'ComponentResult',mount:'/lume-ssr/'}];
    const browser=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});result.chromium=browser.version();
    try{
        for(const fixture of fixtures)for(const base of ['/',fixture.mount]){
            const config={...(await import(pathToFileURL(fixture.configFile))).default,base};
            const outputs={};
            for(const [side,lib] of Object.entries(libs)){
                const outDir='dist-'+side,output=fixture.dir+'/'+outDir;
                await lib.check(config,fixture.dir,{allLinks:true});await lib.build({...config,outDir},fixture.dir);
                const files=await inventory(output);outputs[side]=files;
                const body={fixture:fixture.name,side,base,files:Object.keys(files).length,totalBytes:Object.values(files).reduce((n,x)=>n+x.bytes,0),inventorySha256:hashInventory(files),browserAssets:{}};
                for(const file of Object.keys(files).filter(file=>file.endsWith('.js'))){const data=await readFile(output+'/'+file);body.browserAssets[file]={raw:data.length,gzip:gzipSync(data).length,brotli:brotliCompressSync(data).length,sha256:sha(data)};}
                result.fixtures.push(body);
                for(const mode of ['preview','serve','prerender']){
                    const host=mode==='preview'?await preview(packages[side]+'/src/cli.js',fixture,base,outDir):await lib.serve(config,fixture.dir,{port:0,...(mode==='prerender'?{prerender:['/',fixture.reading]}:{})});
                    try{
                        result.http.push({fixture:fixture.name,side,base,mode,...await http(mode,host,files,output)});
                        result.browser.push({fixture:fixture.name,side,base,mode,...await browserCheck(browser,host,fixture)});
                    }finally{await host.close();}
                }
            }
            assert.deepEqual(outputs.current,outputs.mirror);
        }
    }finally{await browser.close();}
    for(const group of ['fixtures','http','browser'])for(const a of result[group].filter(x=>x.side==='current')){
        const b=result[group].find(x=>x.side==='mirror'&&x.fixture===a.fixture&&x.base===a.base&&x.mode===a.mode);
        assert.deepEqual({...a,side:null},{...b,side:null});
    }
    console.log(JSON.stringify(result,null,2));
}finally{await rm(temp,{recursive:true,force:true});}
