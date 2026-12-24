// Verify the original full build and the installed generator at both mounts.
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {readFile,writeFile,mkdtemp,rm,access} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {importWithLanding} from './import-landing.mjs';

const args=process.argv.slice(2);
if(args.length!==3||!process.env.PLAYWRIGHT_CORE||!process.env.CHROMIUM)
    throw Error('Usage: PLAYWRIGHT_CORE=... CHROMIUM=... node verify-landing.mjs <Lume.js checkout> <original build> <packed CLI>');
const [checkout,originalSite,cli]=args.map(p=>path.resolve(p));
const {parse}=await import(pathToFileURL(createRequire(path.join(checkout,'package.json')).resolve('parse5')));
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const git=(...a)=>execFileSync('git',['-C',checkout,...a],{maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']});
const attr=(node,key)=>node.attrs?.find(a=>a.name===key)?.value;
const hasClass=(node,name)=>attr(node,'class')?.split(/\s+/).includes(name);
const walk=(node,fn)=>{fn(node);for(const child of node.childNodes??[])walk(child,fn);};
const all=(node,predicate)=>{const result=[];walk(node,n=>{if(predicate(n))result.push(n);});return result;};
const find=(node,predicate)=>all(node,predicate)[0];
const text=n=>n.nodeName==='#text'?n.value:(n.childNodes??[]).map(text).join('');
const norm=n=>text(n).replace(/\s+/g,' ').trim();
const parseFile=async(root,route)=>parse(await readFile(path.join(root,route,'index.html'),'utf8'));
const originalHome=find(await parseFile(originalSite,'/'),n=>n.tagName==='main');
const originalExamples=find(await parseFile(originalSite,'/examples/'),n=>n.tagName==='main');
const referenceSections=all(originalHome,n=>n.tagName==='h2').map(n=>[attr(n,'id'),norm(n)]);
const referenceButtons=all(find(originalHome,n=>hasClass(n,'hero-actions')),n=>n.tagName==='a').map(n=>[norm(n),attr(n,'href').slice('/lume-js/'.length)]);
const referenceFeatures=all(originalHome,n=>hasClass(n,'feature')).map(n=>[norm(find(n,k=>k.tagName==='h3')),norm(find(n,k=>k.tagName==='p'))]);
const referenceTable=all(find(originalHome,n=>n.tagName==='table'),n=>n.tagName==='tr').map(n=>n.childNodes.filter(c=>['td','th'].includes(c.tagName)).map(norm));
const referenceCode=all(originalHome,n=>n.tagName==='pre').map(n=>find(n,k=>['code','samp'].includes(k.tagName))).filter(Boolean).map(n=>text(n).trim());
const referenceGroups=all(originalExamples,n=>hasClass(n,'example-group')).map(n=>({
    heading:[attr(find(n,k=>k.tagName==='h2'),'id'),norm(find(n,k=>k.tagName==='h2'))],
    rows:all(n,k=>hasClass(k,'example-description')).map(k=>[norm(find(k,m=>m.tagName==='h3')),norm(find(k,m=>m.tagName==='p')),all(k,m=>m.tagName==='code').map(norm)]),
    run:all(n,k=>k.tagName==='a'&&attr(k,'aria-label')?.startsWith('Run demo:')).map(k=>attr(k,'href').slice('/lume-js/examples/'.length))
}));
assert.equal(referenceSections.length,4);assert.equal(referenceFeatures.length,6);assert.equal(referenceTable.length,6);
assert.equal(referenceCode.length,6);assert.equal(referenceGroups.length,4);assert.equal(referenceGroups.flatMap(g=>g.rows).length,11);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
const tmp=await mkdtemp(path.join(os.tmpdir(),'lume-landing-'));
try{
    for(const base of ['/','/lume-js/']){
        const cwd=path.join(tmp,base==='/'?'root':'subpath'),siteUrl='https://docs.example.invalid'+base;
        const config=await importWithLanding(checkout,originalSite,cwd,base);
        Object.assign(config,{siteUrl,sitemap:true,search:true});
        await writeFile(path.join(cwd,'lume.config.mjs'),'export default '+JSON.stringify(config));
        const provenance=JSON.parse(await readFile(path.join(cwd,'landing-source.json'),'utf8'));
        for(const source of provenance.sources)assert.equal(hash(git('show',source.commit+':'+source.path)),source.sha256);
        for(const page of provenance.pages)assert.equal(hash(await readFile(path.join(cwd,page.path))),page.sha256);
        const docs=JSON.parse(await readFile(path.join(cwd,'source-manifest.json'),'utf8'));let count=0;
        for(const collection of docs.collections)for(const f of collection.files){
            const local=await readFile(path.join(cwd,config.collections.find(c=>c.label===collection.label).source,f.path));
            assert.equal(hash(local),f.sha256);assert.equal(hash(git('show',collection.commit+':'+f.path)),f.sha256);count++;
        }
        assert.equal(count,403);
        for(const command of ['check','build'])execFileSync(process.execPath,[cli,command],{cwd,stdio:'inherit'});
        const out=path.join(cwd,'dist-docs');
        const manifest=JSON.parse(await readFile(path.join(out,'manifest.json'),'utf8'));
        assert.equal(manifest.length,408);
        const homeTree=await parseFile(out,'/'), examplesTree=await parseFile(out,'/examples/');
        const home=find(homeTree,n=>n.tagName==='article'),examples=find(examplesTree,n=>n.tagName==='article');
        assert.equal(norm(find(home,n=>n.tagName==='h1')),norm(find(originalHome,n=>n.tagName==='h1')));
        assert.equal(norm(find(home,n=>hasClass(n,'home-tagline'))),norm(find(originalHome,n=>hasClass(n,'hero-lede'))));
        assert.deepEqual(all(home,n=>n.tagName==='h2'&&attr(n,'id')?.endsWith('-heading')).map(n=>[attr(n,'id'),norm(n)]),referenceSections);
        assert.deepEqual(all(find(home,n=>hasClass(n,'home-actions')),n=>n.tagName==='a').map(n=>[norm(n),attr(n,'href').slice(base.length)]),referenceButtons);
        const features=all(home,n=>n.tagName==='h3').map(n=>[norm(n),norm(n.parentNode.childNodes[n.parentNode.childNodes.indexOf(n)+2])]);
        assert.deepEqual(features,referenceFeatures);
        assert.deepEqual(all(find(home,n=>n.tagName==='table'),n=>n.tagName==='tr').map(n=>n.childNodes.filter(c=>['td','th'].includes(c.tagName)).map(norm)),referenceTable);
        assert.deepEqual(all(home,n=>n.tagName==='pre').map(n=>text(find(n,k=>k.tagName==='code')).trim()),referenceCode);
        const sections=[];let group,row;
        for(const node of examples.childNodes){
            if(node.tagName==='h2'){group={heading:[attr(node,'id'),norm(node)],rows:[],run:[]};sections.push(group);row=undefined;}
            if(node.tagName==='h3'){row=[norm(node)];group.rows.push(row);}
            if(node.tagName==='p'&&row&&row.length===1)row.push(norm(node));
            else if(node.tagName==='p'&&row&&norm(node).startsWith('Uses:'))row.push(all(node,n=>n.tagName==='code').map(norm));
            if(node.tagName==='p'&&row){
                const a=find(node,n=>n.tagName==='a'&&attr(n,'href')?.startsWith('https://sathvikc.github.io/lume-js/examples/'));
                if(a)group.run.push(attr(a,'href').slice('https://sathvikc.github.io/lume-js/examples/'.length));
            }
        }
        assert.deepEqual(sections,referenceGroups);
        const sourceLinks=all(examples,n=>n.tagName==='a'&&attr(n,'download'));
        assert.equal(sourceLinks.length,23);assert.equal(provenance.downloads.length,23);
        for(const f of provenance.downloads){
            assert.equal(hash(await readFile(path.join(cwd,f.source))),f.sha256);
            assert.equal(hash(git('show',provenance.commit+':'+f.path)),f.sha256);
            assert.equal(hash(await readFile(path.join(out,f.route))),f.sha256);
            const link=sourceLinks.find(n=>attr(n,'href')===base+f.route.slice(1));
            assert.equal(attr(link,'download'),path.basename(f.path));
        }
        for(const group of referenceGroups)for(const run of group.run)
            await assert.rejects(access(path.join(out,'examples',run,'index.html')),e=>e.code==='ENOENT');
        assert.equal(all(homeTree,n=>n.tagName==='script').length,1); // existing legacy bookmark resolver
        assert.equal(all(examplesTree,n=>n.tagName==='script').length,0);
        assert.equal(all(home,n=>['script','iframe','input','button'].includes(n.tagName)).length,0);
        const urls=xml=>[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
        const originalPaths=urls(await readFile(path.join(originalSite,'sitemap.xml'),'utf8')).map(u=>new URL(u).pathname.slice('/lume-js/'.length));
        const outputPaths=urls(await readFile(path.join(out,'sitemap.xml'),'utf8')).map(u=>new URL(u).pathname.slice(base.length));
        assert.equal(originalPaths.length,63);assert.equal(outputPaths.length,52);
        assert.deepEqual(outputPaths.sort(),originalPaths.filter(p=>p.startsWith('docs/')||p==='versions/'||p.startsWith('changelog/')||p===''||p==='examples/').sort());
        const child=spawn(process.execPath,[cli,'preview','4281'],{cwd,stdio:['ignore','pipe','inherit']});
        try{
            await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('exit',reject);});
            const origin='http://127.0.0.1:4281';
            for(const width of [320,1280]){
                const context=await browser.newContext({javaScriptEnabled:false,viewport:{width,height:800},acceptDownloads:true}),outside=[];
                await context.route('**/*',route=>{const url=route.request().url();if(url.startsWith(origin+'/'))return route.continue();outside.push(url);return route.abort();});
                const page=await context.newPage();
                assert.equal((await page.goto(origin+base)).status(),200);
                assert.equal(await page.locator('nav[aria-label="Documentation versions"]').count(),0);
                await page.keyboard.press('Tab');assert.equal(await page.locator(':focus').textContent(),'Skip to content');
                assert.deepEqual(await page.locator('html').evaluate(el=>[el.clientWidth,el.scrollWidth]),[width,width]);
                for(const [label,dest] of referenceButtons){
                    await page.goto(origin+base);
                    await page.getByRole('link',{name:label,exact:true}).click();
                    await page.waitForURL(origin+base+dest);
                    await page.locator('nav[aria-label="Documentation versions"]').waitFor({state:'attached'});
                    assert.equal(page.url(),origin+base+dest);
                    assert.equal(await page.locator('nav[aria-label="Documentation versions"] a').count(),10);
                    assert.equal(await page.locator('header a.search-link').count(),1);
                }
                await page.getByRole('link',{name:'Examples',exact:true}).first().click();
                await page.waitForURL(origin+base+'examples/');
                await page.getByRole('heading',{name:'Examples',exact:true,level:1}).waitFor();
                assert.equal(page.url(),origin+base+'examples/');
                assert.equal(await page.locator('nav[aria-label="Documentation versions"]').count(),0);
                assert.deepEqual(await page.locator('html').evaluate(el=>[el.clientWidth,el.scrollWidth]),[width,width]);
                await page.keyboard.press('Tab');assert.equal(await page.locator(':focus').textContent(),'Skip to content');
                const download=page.waitForEvent('download');
                await page.getByRole('link',{name:'Download HTML: Todo list',exact:true}).click();
                const downloaded=await download;
                assert.equal(downloaded.suggestedFilename(),'index.html');
                assert.equal(hash(await readFile(await downloaded.path())),provenance.downloads.find(f=>f.path==='examples/todo/index.html').sha256);
                await page.getByRole('link',{name:'Home',exact:true}).first().click();
                await page.waitForURL(origin+base);
                await page.getByRole('heading',{name:'Reactive state for plain HTML',exact:true,level:1}).waitFor();
                assert.equal(page.url(),origin+base);
                assert.deepEqual(outside,[]);
                await context.close();
            }
            const context=await browser.newContext(),page=await context.newPage(),outside=[];
            await context.route('**/*',route=>{const url=route.request().url();if(url.startsWith(origin+'/'))return route.continue();outside.push(url);return route.abort();});
            await page.goto(origin+base+'#/examples');
            await page.waitForURL(origin+base+'examples/');
            await page.goto(origin+base+'?_r=/docs/guides/quick-start/');
            await page.waitForURL(origin+base+'docs/guides/quick-start/');
            assert.deepEqual(outside,[]);await context.close();
        }finally{child.kill();await new Promise(resolve=>child.once('exit',resolve));}
        console.log('PASS',base,'408 routes; 403 source files; 4 home sections, 6 feature descriptions, 5 size rows, 6 snippet/output blocks, 11 catalog entries across 4 groups, 23 downloads; 52/63 sitemap routes; JS-off navigation/download; legacy homepage routes');
    }
}finally{await browser.close();await rm(tmp,{recursive:true,force:true});}
