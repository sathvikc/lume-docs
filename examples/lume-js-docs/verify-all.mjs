import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {execFileSync,spawn} from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import {visit} from 'unist-util-visit';
import {importAll,versions} from './import-all.mjs';

const [checkout,originalSite,cli]=process.argv.slice(2).map(p=>path.resolve(p));
if(!checkout||!originalSite||!cli||!process.env.PLAYWRIGHT_CORE||!process.env.CHROMIUM)throw Error('Usage: PLAYWRIGHT_CORE=<module> CHROMIUM=<binary> node verify-all.mjs <checkout> <original-site> <cli>');
const {parse}=await import(pathToFileURL(path.join(checkout,'node_modules/parse5/dist/index.js')));
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const parser=unified().use(remarkParse).use(remarkGfm);
const attr=(node,name)=>node.attrs?.find(a=>a.name===name)?.value;
function descendants(node){
    const items=[];
    for(const child of node.childNodes??[])items.push(child,...descendants(child));
    return items;
}
const textOf=node=>node.nodeName==='#text'?node.value:(node.childNodes??[]).map(textOf).join('');
const root=await mkdtemp(path.join(os.tmpdir(),'lume-all-docs-'));
const origin='http://127.0.0.1:4203';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const base of ['/','/lume-js/']){
    const dest=path.join(root,base==='/'?'root':'subpath');
    const cfg=await importAll(checkout,originalSite,dest,base);
    for(const command of ['check','build'])execFileSync(process.execPath,[cli,command],{cwd:dest,stdio:'inherit'});
    const grouped=cfg.collections.map(c=>({c,pages:c.navigation.flatMap(s=>s.pages)}));
    const expected=grouped.flatMap(g=>g.pages);
    const manifest=JSON.parse(await readFile(path.join(dest,'dist-docs/manifest.json'),'utf8'));
    assert.deepEqual(manifest.map(p=>p.route),expected.map(p=>p.route));
    const targets=new Map(), hrefs=new Set(), external=new Set();
    let headingCount=0, indexedCount=0, codeCount=0, unavailableCount=0, selectorCount=0;
    for(const group of grouped){
        const {c,pages}=group, version=versions.find(v=>v.commit===c.githubSource.commit);
        const original=JSON.parse(await readFile(path.join(originalSite,version.prefix,'search.json'),'utf8'));
        assert.deepEqual(pages.map(p=>'/lume-js'+p.route),original.map(p=>p.url),'original reading order');
        for(const [i,p] of pages.entries()){
            const source=execFileSync('git',['-C',checkout,'show',version.commit+':'+p.file]);
            assert.deepEqual(await readFile(path.join(dest,c.source,p.file)),source);
            const code=[];visit(parser.parse(source.toString()),'code',node=>{code.push(node.value+'\n');});
            const html=parse(await readFile(path.join(dest,'dist-docs',p.route,'index.html'),'utf8'));
            const all=descendants(html), article=all.find(n=>n.tagName==='article');
            assert.ok(article);
            const nodes=descendants(article);
            const generated=nodes.filter(n=>n.tagName==='pre').map(n=>descendants(n).find(c=>c.tagName==='code')).filter(Boolean).map(textOf);
            assert.deepEqual(generated,code,p.route+' source code fidelity');codeCount+=code.length;
            assert.equal(textOf(nodes.find(n=>n.tagName==='h1')),original[i].title);
            const ids=all.map(n=>attr(n,'id')).filter(id=>id!==undefined);
            assert.equal(ids.length,new Set(ids).size,p.route+' duplicate ID');
            const url=origin+base.slice(0,-1)+p.route;targets.set(url,new Set(ids));
            const oldHtml=parse(await readFile(path.join(originalSite,p.route,'index.html'),'utf8'));
            const oldArticle=descendants(oldHtml).find(n=>n.tagName==='article');
            for(const n of descendants(oldArticle).filter(n=>/^h[1-6]$/.test(n.tagName))){
                assert.ok(ids.includes(attr(n,'id')),p.route+' original heading '+attr(n,'id'));headingCount++;
            }
            for(const [,id] of original[i].headings){assert.ok(ids.includes(id),p.route+' indexed heading '+id);indexedCount++;}
            assert.equal(all.filter(n=>n.tagName==='script').length,0);
            assert.equal(all.some(n=>n.tagName==='meta'&&attr(n,'name')==='robots'&&attr(n,'content')==='noindex'),c.noindex);
            const nav=all.find(n=>n.tagName==='nav'&&attr(n,'aria-label')==='Documentation versions');
            const selector=descendants(nav).filter(n=>n.tagName==='a');
            assert.equal(selector.length,grouped.length);
            for(const [index,g] of grouped.entries()){
                const matching=g.pages.find(other=>other.file===p.file);
                assert.equal(attr(selector[index],'href'),base.slice(0,-1)+(matching?.route??g.c.entry));
                assert.equal(textOf(selector[index]),g.c.label+(matching?'':' (introduction)'));
                assert.equal(attr(selector[index],'aria-current'),g===group?'page':undefined);
                selectorCount++;
            }
            unavailableCount+=all.filter(n=>attr(n,'class')==='unavailable-link').length;
            assert.ok(all.some(n=>n.tagName==='a'&&attr(n,'href')==='https://github.com/sathvikc/lume-js/blob/'+version.commit+'/'+p.file));
            for(const a of all.filter(n=>n.tagName==='a')){
                const raw=attr(a,'href');if(!raw)continue;
                const link=new URL(raw,url).href;
                if(link.startsWith(origin+'/'))hrefs.add(link);else external.add(link);
            }
        }
    }
    assert.equal(expected.length,403);assert.equal(unavailableCount,3);
    for(const href of hrefs){
        const target=new URL(href), fragment=decodeURIComponent(target.hash.slice(1));target.hash='';
        assert.ok(targets.has(target.href),'missing link target '+href);
        assert.ok(!fragment||targets.get(target.href).has(fragment),'missing heading '+href);
    }
    // Only inspect Git object existence for excluded pages and source links.
    const pinned=new Set();
    for(const href of external){
        const m=/^https:\/\/github\.com\/sathvikc\/lume-js\/blob\/([0-9a-f]{40})\/([^#]+)(?:#.*)?$/.exec(href);
        if(m)pinned.add(m[1]+':'+decodeURIComponent(m[2]));
    }
    for(const target of pinned)execFileSync('git',['-C',checkout,'cat-file','-e',target]);
    console.log('PASS static corpus',base,expected.length,'pages',codeCount,'code blocks',headingCount,'original heading IDs',indexedCount,'indexed heading IDs',hrefs.size,'local URLs',selectorCount,'version links',unavailableCount,'documented unavailable links');
    const redirects=Object.entries(cfg.redirects);
    assert.deepEqual(JSON.parse(await readFile(path.join(dest,'dist-docs/redirects.json'),'utf8')),Object.fromEntries(redirects.map(([from,to])=>[from,base.slice(0,-1)+to])));
    const child=spawn(process.execPath,[cli,'preview','4203'],{cwd:dest,stdio:['ignore','pipe','inherit']});
    try{
        await new Promise((r,j)=>{child.stdout.once('data',r);child.once('exit',code=>j(Error('Preview exited: '+code)));});
        const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:900}}), page=await ctx.newPage();
        for(const g of grouped){
            await page.goto(origin+base.slice(0,-1)+g.c.entry);
            assert.equal(await page.locator('script').count(),0);
            assert.equal(await page.locator('html').evaluate(el=>el.scrollWidth-el.clientWidth),0);
            const versionNav=page.getByRole('navigation',{name:'Documentation versions'});
            await versionNav.locator('summary').click();
            assert.equal(await versionNav.locator('a').count(),10);
            const old=versionNav.getByRole('link',{name:'1.0.0',exact:true});
            await old.click();assert.equal(page.url(),origin+base.slice(0,-1)+'/docs/1.0/');
        }
        // This page does not exist in 1.0, so switching explicitly goes to introduction.
        await page.goto(origin+base.slice(0,-1)+'/docs/api/addons/bindLive/');
        await page.getByRole('navigation',{name:'Documentation versions'}).locator('summary').click();
        await page.getByRole('link',{name:'1.0.0 (introduction)',exact:true}).click();
        assert.equal(page.url(),origin+base.slice(0,-1)+'/docs/1.0/');
        assert.equal(await page.locator('.unavailable-link').count(),3);
        for(const [from,to] of redirects){
            const expected=origin+base.slice(0,-1)+to;
            await page.goto(origin+base.slice(0,-1)+from);await page.waitForURL(expected);
        }
        await page.setViewportSize({width:1280,height:900});
        await page.goto(origin+base.slice(0,-1)+'/docs/');
        await page.keyboard.press('Tab');assert.equal(await page.locator(':focus').textContent(),'Skip to content');
        assert.equal(await page.locator('html').evaluate(el=>el.scrollWidth-el.clientWidth),0);
        await ctx.close();
        const js=await browser.newContext(), p=await js.newPage();
        await p.goto(origin+base.slice(0,-1)+'/docs/introduction/#when-it-fits');
        await p.waitForURL(origin+base.slice(0,-1)+'/docs/#when-it-fits');await js.close();
        console.log('PASS browser',base,'10 version selectors, explicit fallback, 46 redirects, incoming fragment, 320/1280px');
    }finally{if(child.exitCode===null&&child.signalCode===null){child.kill();await new Promise(r=>child.once('exit',r));}}
 }
}finally{await browser.close();await rm(root,{recursive:true,force:true});}
