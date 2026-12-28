// Fetch exact public documentation pages for reproducible cross-site adoption.
// No third-party text is committed, and only the explicitly pinned paths are read.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import { visit } from 'unist-util-visit';
import { pathToFileURL } from 'node:url';
const {build}=await import(process.env.LUME_INSTALLED_ENTRY?pathToFileURL(process.env.LUME_INSTALLED_ENTRY):new URL('../../src/index.js',import.meta.url));
const referenceEntry=process.env.LUME_REFERENCE_ENTRY;
const buildReference=referenceEntry?(await import(pathToFileURL(referenceEntry))).build:null;
async function compareBodyOutput(config,root,repo){
    await buildReference({...config,outDir:'reference-docs'},root);
    const actual=path.join(root,'dist-docs'),before=path.join(root,'reference-docs');
    async function inventory(dir){
        return (await readdir(dir,{recursive:true,withFileTypes:true}))
            .filter(file=>file.isFile())
            .map(file=>path.relative(dir,path.join(file.parentPath,file.name))).sort();
    }
    const files=await inventory(actual);
    assert.deepEqual(files,await inventory(before));
    const changed=[];
    for(const file of files){
        if(!(await readFile(path.join(actual,file))).equals(await readFile(path.join(before,file))))changed.push(file);
    }
    assert.ok(changed.every(file=>file==='_search/index.html'),JSON.stringify(changed));
    console.log(JSON.stringify({repo,base:config.base,search:config.search,files:files.length,changed}));
}


const sources=[
    {repo:'withastro/starlight',ref:'4b250bebc7146f03b176b48d500cef94f449d1e0',prefix:'docs/src/content/docs/',site:'https://starlight.astro.build/',license:'385b09dbf084027aa08be278f255975d5fd27406',section:'Reference',pages:[
        ['reference/frontmatter.md','a85c4f8471d54126db6bb45a0c5d8cce40199f61','Frontmatter Reference'],
        ['reference/overrides.md','ef01d0c4f7f5c325e4efff0f1029646198dfb06e','Overrides Reference']
    ]},
    {repo:'vuejs/vitepress',ref:'82705dd4c47e349ca05fab497283b5fa618f43b7',prefix:'docs/en/',site:'https://vitepress.dev/',license:'93a897153237ffe428d1b9ad5660a22e9e0b9ca9',section:'Guide',pages:[
        ['guide/routing.md','88387aa8e41bfb64861b13fbee2ebd72df7f35d7','Routing'],
        ['guide/asset-handling.md','76b0c1c49b7965f780d7653217bb09e6ce3049a5','Asset Handling'],
        ['reference/default-theme-nav.md','02caac4154dd32ab5dac59f837b93dd4cd759113','Nav'],
        ['reference/default-theme-sidebar.md','559cd61d6c15ca84f79974bea7278c66ba4b0e6f','Sidebar']
    ]}
];
const fetchPinned=(source,file,sha)=>{
    const bytes=execFileSync('curl',['-fsSL','--max-time','60','https://raw.githubusercontent.com/'+source.repo+'/'+source.ref+'/'+file],{maxBuffer:2**20});
    const blob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
    assert.equal(blob,sha,file);return bytes.toString('utf8');
};
const route=file=>'/'+file.replace(/\.md$/,'')+'/';
function adaptLinks(source,file,content){
    const patches=[];
    const tree=unified().use(remarkParse).parse(content);
    visit(tree,['link','definition'],node=>{
        const url=node.url;
        if(!url||url.startsWith('#')||/^[a-z][a-z\d+.-]*:/i.test(url))return;
        const dst=new URL(url,new URL(file,source.site));
        const candidate=dst.pathname.replace(/^\//,'').replace(/\/$|\.html$|\.md$/,'')+'.md';
        const target=source.pages.find(([f])=>f===candidate);
        const replacement=target?route(target[0])+dst.hash:dst.href.replace(/\.md(?=#|$)/,'');
        const start=node.position.start.offset,end=node.position.end.offset;
        const original=content.slice(start,end);
        const at=original.lastIndexOf(url);
        assert.ok(at>=0,'Could not locate exact destination: '+original);
        patches.push({start:start+at,end:start+at+url.length,value:replacement});
    });
    for(const edit of patches.sort((a,b)=>b.start-a.start))content=content.slice(0,edit.start)+edit.value+content.slice(edit.end);
    return {content,count:patches.length};
}
// Optional real-browser checks; these tools are not runtime dependencies.
// Point at a local directory containing playwright-core and set CHROMIUM to the browser executable.
async function browserCheck(root,base,nav){
    if(!process.env.LUME_BROWSER_TOOLS)return;
    const require=createRequire(path.resolve(process.env.LUME_BROWSER_TOOLS,'package.json'));
    const {chromium}=require('playwright-core');
    if(!process.env.CHROMIUM)throw Error('CHROMIUM executable is required for browser verification');
    const server=createServer(async(req,res)=>{
        try{
            const pathname=new URL(req.url,'http://localhost').pathname;
            const file=pathname.slice(base.length)+(pathname.endsWith('/')?'index.html':'');
            if(!pathname.startsWith(base)||file.includes('..'))throw Error('invalid path');
            res.setHeader('Content-Type',file.endsWith('.css')?'text/css':file.endsWith('.js')?'text/javascript':'text/html');
            res.end(await readFile(path.join(root,'dist-docs',file)));
        }catch{res.statusCode=404;res.end('Not found');}
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const origin='http://127.0.0.1:'+server.address().port;
    let browser;
    try{
        browser=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage'],executablePath:process.env.CHROMIUM,headless:true});
        for(const width of [320,1280]){
            const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width,height:720}});
            await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
            const page=await ctx.newPage();
            for(const item of nav){
                const url=origin+base.slice(0,-1)+item.route;
                assert.equal((await page.goto(url)).status(),200);
                assert.equal(await page.locator('h1').textContent(),item.title);
                const current=page.locator('nav[aria-label="Documentation"] a[aria-current="page"]');
                assert.equal(await current.count(),1);
                assert.ok(await current.evaluate(a=>{for(let n=a.parentElement;n;n=n.parentElement)if(n.tagName==='DETAILS'&&!n.open)return false;return true;}));
                assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page overflow');
                assert.equal(await page.locator('script').count(),0);
                await page.keyboard.press('Tab');
                assert.equal(await page.locator(':focus').textContent(),'Skip to content');
            }
            await page.getByRole('banner').getByRole('link',{name:'Search',exact:true}).click();
            assert.ok(await page.locator('#search-results a').count()>=nav.length);
            assert.equal(await page.locator('#search-controls').isVisible(),false);
            await ctx.close();
            const js=await browser.newPage({viewport:{width,height:720}});
            await js.goto(origin+base.slice(0,-1)+nav[0].route);
            await js.getByRole('banner').getByRole('link',{name:'Search',exact:true}).click();
            const q=js.locator('#search-query');await q.fill(nav[0].title);
            assert.ok(await js.locator('#search-results li:visible').count()>0);
            await q.fill('no-such-heading-982345');assert.equal(await js.locator('#search-results li:visible').count(),0);
            await js.getByRole('button',{name:'Clear'}).click();assert.ok(await js.locator('#search-results li:visible').count()>=nav.length);
            await js.close();
        }
    }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
}
for(const source of sources){
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-real-adopter-'));
    try{
        assert.match(fetchPinned(source,'LICENSE',source.license),/MIT License/);
        let links=0;const codeCounts=new Map();
        const nav=[];
        for(const [file,sha,title] of source.pages){
            const input=fetchPinned(source,source.prefix+file,sha);
            const {content,count}=adaptLinks(source,file,input);links+=count;let blocks=0;visit(unified().use(remarkParse).parse(content),'code',()=>{blocks++;});codeCounts.set(route(file),blocks);
            const target=path.join(root,'docs',file);
            await mkdir(path.dirname(target),{recursive:true});await writeFile(target,content);
            nav.push({file,route:route(file),title});
        }
        for(const base of ['/','/test/']){
            const config={search:buildReference?'body':true,frontmatter:true,headingIds:'github',title:source.repo,base,entry:nav[0].route,navigation:source.repo==='vuejs/vitepress'?[{title:'Guide',pages:nav.slice(0,2)},{title:'Reference',pages:[{title:'Default Theme',pages:nav.slice(2)}]}]:[{title:source.section,pages:nav}]};
            const result=await build(config,root);
            assert.equal(result.pages,nav.length);
            const manifest=JSON.parse(await readFile(path.join(root,'dist-docs/manifest.json'),'utf8'));
            for(const {route:r,title} of nav){
                const entry=manifest.find(p=>p.route===r);
                assert.equal(entry.title,title);assert.ok(entry.description);assert.ok(entry.headings.length);
                const html=await readFile(path.join(root,'dist-docs',r.slice(1),'index.html'),'utf8');
                assert.ok(html.includes('<h1>'+title+'</h1>'));assert.ok(html.includes('name="description"'));
                assert.ok(html.includes('href="'+base.slice(0,-1)+nav[0].route+'"'));assert.equal((html.match(/<pre tabindex="0">/g)??[]).length,codeCounts.get(r),r);
                assert.doesNotMatch(html,/<script>[^<]/);
            }
            if(buildReference)await compareBodyOutput(config,root,source.repo);
            await browserCheck(root,base,nav);
            console.log(source.repo,base,'pages',result.pages,'adapted links',links,'headings',manifest.reduce((a,p)=>a+p.headings.length,0));
        }
    } finally {await rm(root,{recursive:true,force:true});}
}
