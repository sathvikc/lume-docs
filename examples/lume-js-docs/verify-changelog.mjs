// Compare the actual original pinned build and the installed package's output.
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {importWithChangelog} from './import-changelog.mjs';

const args=process.argv.slice(2);
if(args.length!==3||!process.env.PLAYWRIGHT_CORE||!process.env.CHROMIUM)
    throw Error('Usage: PLAYWRIGHT_CORE=... CHROMIUM=... node verify-changelog.mjs <Lume.js checkout> <original build> <packed CLI>');
const [checkout,originalSite,cli]=args.map(p=>path.resolve(p));
const {parse}=await import(pathToFileURL(createRequire(path.join(checkout,'package.json')).resolve('parse5')));
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
const tmp=await mkdtemp(path.join(os.tmpdir(),'lume-changelog-'));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const git=(...a)=>execFileSync('git',['-C',checkout,...a],{maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']});
const routeList=['/changelog/','/changelog/older/'];
const attr=(node,key)=>node.attrs?.find(a=>a.name===key)?.value;
const walk=(node,fn)=>{fn(node);for(const child of node.childNodes??[])walk(child,fn);};
const find=(node,predicate)=>{let result;walk(node,n=>{if(result===undefined&&predicate(n))result=n;});return result;};
const text=node=>node.nodeName==='#text'?node.value:(node.childNodes??[]).map(text).join('');
const normalized=node=>text(node).replace(/\s+/g,' ').trim();
const parseFile=async(root,route)=>parse(await readFile(path.join(root,route,'index.html'),'utf8'));
function sections(article){
    const result=[];let current;
    for(const node of article.childNodes??[]){
        if(node.tagName==='h2'){current={id:attr(node,'id'),headings:[],links:[],lists:[],paragraphs:[]};result.push(current);}
        if(!current)continue;
        walk(node,n=>{
            if(n.tagName==='h2'||n.tagName==='h3')current.headings.push([attr(n,'id'),normalized(n).replace(/#$/,'')]);
            if(n.tagName==='a'&&attr(n,'class')!=='heading-anchor')current.links.push([text(n),attr(n,'href')]);
            if(n.tagName==='li')current.lists.push(normalized(n));
            if(n.tagName==='p')current.paragraphs.push(normalized(n));
        });
    }
    return result;
}
function indexOf(tree,base,original=false){
    const scope=original?find(tree,n=>n.tagName==='nav'&&attr(n,'aria-label')==='Releases'):find(tree,n=>n.tagName==='article');
    assert.ok(scope);
    const result=[];
    walk(scope,n=>{
        if(n.tagName==='li'){
            const a=find(n,e=>e.tagName==='a');const href=a&&attr(a,'href');
            if(href?.startsWith(base+'changelog/')&&href.includes('#'))result.push({href:href.slice(base.length),label:normalized(n)});
        }
    });
    return result;
}
function docsLinks(tree,base){
    const article=find(tree,n=>n.tagName==='article'),links=[];
    walk(article,n=>{if(n.tagName==='a'&&attr(n,'href')===base+'changelog/')links.push(normalized(n));});return links;
}
const originalData=[];
for(const route of routeList){
    const tree=await parseFile(originalSite,route);
    originalData.push({sections:sections(find(tree,n=>n.tagName==='article')),index:indexOf(tree,'/lume-js/',true)});
}
assert.equal(originalData[0].index.length,26);
assert.deepEqual(originalData[0].index,originalData[1].index);
assert.equal(originalData.flatMap(d=>d.sections.flatMap(s=>s.headings)).length,88);
assert.equal(originalData.flatMap(d=>d.sections.flatMap(s=>s.links)).length,126);
assert.equal(originalData.flatMap(d=>d.sections.flatMap(s=>s.lists)).length,151);
try{
    for(const base of ['/','/lume-js/']){
        const cwd=path.join(tmp,base==='/'?'root':'subpath'),siteUrl='https://docs.example.invalid'+base;
        const config=await importWithChangelog(checkout,originalSite,cwd,base);
        Object.assign(config,{siteUrl,sitemap:true,search:true});
        await writeFile(path.join(cwd,'lume.config.mjs'),'export default '+JSON.stringify(config));
        const provenance=JSON.parse(await readFile(path.join(cwd,'changelog-source.json'),'utf8'));
        for(const source of provenance.sources)assert.equal(hash(git('show',provenance.commit+':'+source.path)),source.sha256);
        for(const page of provenance.pages)assert.equal(hash(await readFile(path.join(cwd,page.path))),page.sha256);
        const original=JSON.parse(await readFile(path.join(cwd,'source-manifest.json'),'utf8'));let count=0;
        for(const collection of original.collections)for(const f of collection.files){
            const local=await readFile(path.join(cwd,config.collections.find(c=>c.label===collection.label).source,f.path));
            assert.equal(hash(local),f.sha256);assert.equal(hash(git('show',collection.commit+':'+f.path)),f.sha256);count++;
        }
        assert.equal(count,403);
        for(const command of ['check','build'])execFileSync(process.execPath,[cli,command],{cwd,stdio:'inherit'});
        const out=path.join(cwd,'dist-docs');
        const manifest=JSON.parse(await readFile(path.join(out,'manifest.json'),'utf8'));
        assert.equal(manifest.length,406);
        assert.deepEqual(manifest.filter(p=>p.route.startsWith('/changelog/')).map(p=>p.route),routeList);
        let docsLinkCount=0;const docsWithLinks=[];
        for(const {route} of manifest.filter(p=>p.route.startsWith('/docs/'))){
            const expected=docsLinks(await parseFile(originalSite,route),'/lume-js/');
            const actual=docsLinks(await parseFile(out,route),base);
            assert.deepEqual(actual,expected,route);docsLinkCount+=actual.length;if(actual.length)docsWithLinks.push({route,label:actual[0]});
        }
        assert.equal(docsLinkCount,13);
        for(const [i,route] of routeList.entries()){
            const tree=await parseFile(out,route);
            const article=find(tree,n=>n.tagName==='article');
            assert.deepEqual(sections(article),originalData[i].sections,route);
            assert.deepEqual(indexOf(tree,base),originalData[i].index,route);
            assert.equal(find(tree,n=>n.tagName==='meta'&&attr(n,'name')==='robots'),undefined);
            assert.equal(find(tree,n=>n.tagName==='script'),undefined);
        }
        const urls=xml=>[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
        const originalPaths=urls(await readFile(path.join(originalSite,'sitemap.xml'),'utf8')).map(u=>new URL(u).pathname.slice('/lume-js/'.length));
        const outputPaths=urls(await readFile(path.join(out,'sitemap.xml'),'utf8')).map(u=>new URL(u).pathname.slice(base.length));
        assert.equal(originalPaths.length,63);assert.equal(outputPaths.length,50);
        assert.deepEqual(outputPaths.sort(),originalPaths.filter(p=>p.startsWith('docs/')||p==='versions/'||p.startsWith('changelog/')).sort());
        const child=spawn(process.execPath,[cli,'preview','4279'],{cwd,stdio:['ignore','pipe','inherit']});
        try{
            await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('exit',reject);});
            const origin='http://127.0.0.1:4279';
            for(const width of [320,1280]){
                const context=await browser.newContext({javaScriptEnabled:false,viewport:{width,height:800}}),outside=[];
                await context.route('**/*',route=>{const url=route.request().url();if(url.startsWith(origin+'/'))return route.continue();outside.push(url);return route.abort();});
                const page=await context.newPage();
                for(const route of routeList){
                    assert.equal((await page.goto(origin+base+route.slice(1))).status(),200);
                    assert.equal(await page.locator('nav[aria-label="Documentation versions"]').count(),0);
                    assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'),siteUrl+route.slice(1));
                    await page.keyboard.press('Tab');assert.equal(await page.locator(':focus').textContent(),'Skip to content');
                    const [client,scroll]=await page.locator('html').evaluate(el=>[el.clientWidth,el.scrollWidth]);assert.equal(scroll,client);
                }
                // Use the index links (including links crossing the page split),
                // with no client script to compensate for lost fragments.
                for(const r of originalData[0].index){
                    await page.goto(origin+base+'changelog/');
                    await page.locator(`article a[href="${base+r.href}"]`).click();
                    assert.equal(page.url(),origin+base+r.href);
                    assert.ok(await page.evaluate(id=>!!document.getElementById(id),decodeURIComponent(new URL(page.url()).hash.slice(1))),r.href);
                }
                const sample=docsWithLinks[0];await page.goto(origin+base+sample.route.slice(1));
                assert.equal(await page.locator('nav[aria-label="Documentation versions"] a').count(),10);
                await page.locator(`article a[href="${base}changelog/"]`).first().click();
                assert.equal(page.url(),origin+base+'changelog/');
                assert.deepEqual(outside,[]);await context.close();
            }
        }finally{child.kill();await new Promise(resolve=>child.once('exit',resolve));}
        console.log('PASS changelog',base,'406 pages; 403 source hashes; 88 section headings, 126 release-body links, 151 list items, 26 release-index entries per page, 13 relative docs links; 50 sitemap URLs; 52 JS-off index navigations');
    }
}finally{await browser.close();await rm(tmp,{recursive:true,force:true});}
