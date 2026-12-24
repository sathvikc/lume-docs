// Actual entry-point verification for an installed package, from a local
// source checkout. Browser tools are provided by the verifier, not runtime deps.
import assert from 'node:assert/strict';
import { readFile,mkdtemp,rm } from 'node:fs/promises';
import { execFileSync,spawn } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import { visit } from 'unist-util-visit';
import { commit,files,importDocs } from './import.mjs';

const checkout=process.argv[2], cli=process.argv[3];
if(!checkout||!cli||!process.env.PLAYWRIGHT_CORE||!process.env.CHROMIUM)throw Error('Usage: PLAYWRIGHT_CORE=<absolute module> CHROMIUM=<binary> node verify.mjs <SSR checkout> <installed cli>');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const parser=unified().use(remarkParse).use(remarkGfm);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
const root=await mkdtemp(path.join(os.tmpdir(),'lume-ssr-docs-'));
const origin='http://127.0.0.1:4198';
const route=file=>file==='README.md'?'/':'/'+file.slice(0,-3)+'/';
try{
    for(const base of ['/','/lume-ssr/']){
        const dest=path.join(root,base==='/'?'root':'subpath');
        await importDocs(checkout,dest,base);
        for(const cmd of ['check','build'])execFileSync(process.execPath,[cli,cmd],{cwd:dest,stdio:'inherit'});
        const child=spawn(process.execPath,[cli,'preview','4198'],{cwd:dest,stdio:['ignore','pipe','inherit']});
        try{
            await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('exit',reject);});
            for(const width of [320,1280]){
                const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width,height:900}});
                const page=await ctx.newPage(), targets=new Map(), links=new Set(), externals=new Set();
                let codeCount=0;
                for(const file of files){
                    const original=execFileSync('git',['-C',checkout,'show',commit+':'+file]);
                    assert.deepEqual(await readFile(path.join(dest,'docs',file)),original);
                    const codes=[];
                    visit(parser.parse(original.toString()),'code',node=>{codes.push(node.value+'\n');});
                    const url=origin+base.slice(0,-1)+route(file);
                    assert.equal((await page.goto(url)).status(),200);
                    assert.deepEqual(await page.locator('article pre code').allTextContents(),codes,'code block fidelity '+file);
                    codeCount+=codes.length;
                    assert.equal(await page.locator('script').count(),0);
                    assert.equal(await page.locator('article h1').count(),1);
                    assert.equal(await page.locator('nav[aria-label="Documentation"] a[aria-current="page"]').count(),1);
                    assert.equal(await page.locator('nav[aria-label="Documentation"] a').count(),files.length);
                    assert.ok((await page.getByRole('link',{name:'View source on GitHub'}).getAttribute('href')).includes(commit+'/'+file));
                    assert.equal(await page.locator('html').evaluate(el=>el.scrollWidth-el.clientWidth),0,'horizontal overflow '+file);
                    await page.keyboard.press('Tab');
                    assert.equal(await page.locator(':focus').textContent(),'Skip to content');
                    const ids=await page.locator('[id]').evaluateAll(els=>els.map(el=>el.id));
                    assert.equal(ids.length,new Set(ids).size,'unique IDs');
                    targets.set(url,new Set(ids));
                    for(const href of await page.locator('a[href]').evaluateAll(els=>els.map(el=>el.href))){
                        if(href.startsWith(origin+'/'))links.add(href);else externals.add(href);
                    }
                }
                for(const href of links){
                    const url=new URL(href), id=decodeURIComponent(url.hash.slice(1));url.hash='';
                    assert.ok(targets.has(url.href),'missing local route '+href);
                    assert.ok(!id||targets.get(url.href).has(id),'missing local fragment '+href);
                }
                assert.equal((await ctx.request.get(origin+base+'not-found/')).status(),404);
                // Check every pinned GitHub external path exists in the selected
                // Git object without reading omitted files (such as SECURITY).
                for(const href of externals){
                    const prefix='https://github.com/sathvikc/lume-ssr/blob/'+commit+'/';
                    if(href.startsWith(prefix))execFileSync('git',['-C',checkout,'cat-file','-e',commit+':'+decodeURIComponent(href.slice(prefix.length).split('#')[0])]);
                }
                console.log('PASS',base,width,'px:',files.length,'pages,',codeCount,'code blocks,',links.size,'local URLs,',externals.size,'external URLs; no browser JS');
                await ctx.close();
            }
            if(process.env.AXE){
                const {default:AxeBuilder}=await import(pathToFileURL(process.env.AXE));
                const audit=await browser.newContext({viewport:{width:1280,height:900}});
                const page=await audit.newPage();
                for(const scheme of ['light','dark']){
                    await page.emulateMedia({colorScheme:scheme});
                    for(const file of files){
                        await page.goto(origin+base.slice(0,-1)+route(file));
                        const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
                        assert.deepEqual(result.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[],file+' '+scheme);
                    }
                }
                console.log('PASS',base,'axe WCAG 2.0/2.1 A/AA, light/dark (automated check)');
                await audit.close();
            }
        }finally{child.kill();await new Promise(resolve=>child.once('exit',resolve));}
    }
}finally{await browser.close();await rm(root,{recursive:true,force:true});}
