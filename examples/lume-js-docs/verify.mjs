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
import {importDocs,snapshots} from './import.mjs';

const [checkout,originalSite,cli]=process.argv.slice(2);
if(!checkout||!originalSite||!cli||!process.env.PLAYWRIGHT_CORE||!process.env.CHROMIUM)throw Error('Usage: PLAYWRIGHT_CORE=<module> CHROMIUM=<binary> node verify.mjs <checkout> <original-site> <installed-cli>');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const parser=unified().use(remarkParse).use(remarkGfm);
const root=await mkdtemp(path.join(os.tmpdir(),'lume-js-docs-'));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
const origin='http://127.0.0.1:4199';
try{
    for(const [kind,snapshot] of Object.entries(snapshots)){
        for(const base of ['/','/lume-js/']){
            const dest=path.join(root,kind+(base==='/'?'-root':'-subpath'));
            const cfg=await importDocs(checkout,originalSite,dest,kind,base);
            const pages=cfg.navigation.flatMap(s=>s.pages);
            for(const cmd of ['check','build'])execFileSync(process.execPath,[cli,cmd],{cwd:dest,stdio:'inherit'});
            const old=JSON.parse(await readFile(path.join(originalSite,snapshot.prefix,'search.json'),'utf8'));
            assert.deepEqual(pages.map(p=>'/lume-js'+p.route),old.map(p=>p.url),'original order/routes');
            const child=spawn(process.execPath,[cli,'preview','4199'],{cwd:dest,stdio:['ignore','pipe','inherit']});
            try{
                await new Promise((res,rej)=>{child.stdout.once('data',res);child.once('exit',rej);});
                const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:900}});
                const page=await ctx.newPage(), targets=new Map(), links=new Set();
                let codeCount=0,headingCount=0,disclosures=0;
                for(const [i,p] of pages.entries()){
                    const bytes=execFileSync('git',['-C',checkout,'show',snapshot.commit+':'+p.file]);
                    assert.deepEqual(await readFile(path.join(dest,'content',p.file)),bytes);
                    const codes=[];visit(parser.parse(bytes.toString()),'code',n=>{codes.push(n.value+'\n');});
                    const url=origin+base.slice(0,-1)+p.route;
                    assert.equal((await page.goto(url)).status(),200);
                    assert.deepEqual(await page.locator('article pre code').allTextContents(),codes,p.file+' code fidelity');
                    codeCount+=codes.length;
                    assert.equal(await page.locator('article h1').textContent(),old[i].title);
                    assert.equal(await page.locator('script').count(),0);
                    assert.equal(await page.locator('nav[aria-label="Documentation"] a').count(),pages.length);
                    assert.equal(await page.locator('nav[aria-label="Documentation"] details[open] a[aria-current="page"]').count(),1);
                    assert.equal(await page.locator('html').evaluate(el=>el.scrollWidth-el.clientWidth),0,p.file+' 320px overflow');
                    assert.ok((await page.getByRole('link',{name:'View source on GitHub'}).getAttribute('href')).includes(snapshot.commit+'/'+p.file));
                    const ids=await page.locator('[id]').evaluateAll(els=>els.map(el=>el.id));
                    assert.equal(ids.length,new Set(ids).size);
                    targets.set(url,new Set(ids));
                    const originalHtml=await readFile(path.join(originalSite,p.route,'index.html'),'utf8');
                    const article=/<article class="prose">([\s\S]*?)<\/article>/.exec(originalHtml)?.[1];
                    assert.ok(article,'original article');
                    for(const match of article.matchAll(/<h[1-6] id="([^"]+)"/g)){
                        assert.ok(ids.includes(match[1]),p.file+' missing original heading '+match[1]);headingCount++;
                    }
                    for(const href of await page.locator('a[href]').evaluateAll(els=>els.map(el=>el.href)))if(href.startsWith(origin+'/'))links.add(href);
                    disclosures+=await page.locator('article details').count();
                    if(i===0){
                        await page.keyboard.press('Tab');
                        assert.equal(await page.locator(':focus').textContent(),'Skip to content');
                        const closed=page.locator('nav[aria-label="Documentation"] details:not([open])');
                        const count=await closed.count();await closed.first().locator('summary').click();assert.equal(await closed.count(),count-1);
                    }
                }
                for(const href of links){
                    const url=new URL(href),id=decodeURIComponent(url.hash.slice(1));url.hash='';
                    assert.ok(targets.has(url.href),'missing route '+href);
                    assert.ok(!id||targets.get(url.href).has(id),'missing fragment '+href);
                }
                assert.equal(disclosures,2);
                // Real no-JS redirect navigation to every legacy target.
                const redirects=Object.entries(cfg.redirects);
                for(const [from,to] of redirects){
                    const expected=origin+base.slice(0,-1)+to;
                    await page.goto(origin+base.slice(0,-1)+from);
                    await page.waitForURL(expected);
                }
                // Wide layout spot checks and native disclosure interaction.
                await page.setViewportSize({width:1280,height:900});
                for(const p of [pages[0],pages.find(p=>p.file.endsWith('build-todo-app.md'))]){
                    await page.goto(origin+base.slice(0,-1)+p.route);
                    assert.equal(await page.locator('html').evaluate(el=>el.scrollWidth-el.clientWidth),0);
                }
                await page.locator('article details summary').click();
                assert.equal(await page.locator('article details').getAttribute('open'),'');
                await ctx.close();
                if(redirects.length){
                    const js=await browser.newContext();
                    const p=await js.newPage();
                    await p.goto(origin+base.slice(0,-1)+'/docs/introduction/#when-it-fits');
                    await p.waitForURL(origin+base.slice(0,-1)+'/docs/#when-it-fits');
                    await js.close();
                }
                console.log('PASS',kind,base,pages.length,'pages',codeCount,'code blocks',headingCount,'original heading IDs',links.size,'local URLs',redirects.length,'legacy redirects, no-JS');
            }finally{child.kill();await new Promise(res=>child.once('exit',res));}
        }
    }
}finally{await browser.close();await rm(root,{recursive:true,force:true});}
