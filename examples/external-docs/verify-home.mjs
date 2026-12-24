// Actual pinned homepage metadata, locally adapted, not vendored.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {parse,stringify} from 'yaml';
import {pathToFileURL} from 'node:url';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
const {build}=await import(process.env.LUME_INSTALLED_ENTRY?pathToFileURL(process.env.LUME_INSTALLED_ENTRY):new URL('../../src/index.js',import.meta.url));
const roots=[
 ['vuejs/vitepress','82705dd4c47e349ca05fab497283b5fa618f43b7','docs/en/index.md','93f8f3f6a7f71a224003d39062a384494f9c91f7','93a897153237ffe428d1b9ad5660a22e9e0b9ca9','https://vitepress.dev/'],
 ['withastro/starlight','4b250bebc7146f03b176b48d500cef94f449d1e0','docs/src/content/docs/index.mdx','a2c4611be94640c1f7da52edeb36b21173cf106e','385b09dbf084027aa08be278f255975d5fd27406','https://starlight.astro.build/']
];
const fetch=(r,f,sha)=>{
    const b=execFileSync('curl',['-fsSL','--max-time','60','https://raw.githubusercontent.com/'+r[0]+'/'+r[1]+'/'+f],{maxBuffer:2**20});
    assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),sha);
    return b.toString('utf8');
};
const root=await mkdtemp(path.join(os.tmpdir(),'lume-home-'));
try{
    const values=[];
    for(let i=0;i<roots.length;i++){
        const r=roots[i];assert.match(fetch(r,'LICENSE',r[4]),/MIT License/i);
        const input=fetch(r,r[2],r[3]);
        const m=parse(input.match(/^---\r?\n([\s\S]*?)\r?\n---/)[1]);
        // External source-only destinations remain official website links; MDX
        // body/components, icon HTML and image assets are deliberately omitted.
        const data={layout:'home',title:m.hero.text??m.hero.title,description:m.description,
            hero:{tagline:m.hero.tagline,actions:m.hero.actions.map(({text,link})=>({text,link:new URL(link,r[5]).href}))},
            features:(m.features??[]).map(({title,details})=>({title,details}))};
        values.push(data);
        const dir=path.join(root,'docs'+i);await mkdir(dir);
        await writeFile(path.join(dir,'index.md'),'---\n'+stringify(data)+'---\n\n[Local guide](guide.md)');
        await writeFile(path.join(dir,'guide.md'),'# Local guide\n\n[Home](index.md)');
    }
    for(const base of ['/','/project/']){
        await build({base,frontmatter:true,search:true,collections:[{label:'VitePress',source:'docs0',entry:'/'},{label:'Starlight',source:'docs1',entry:'/next/'}]},root);
        for(let i=0;i<2;i++){
            const html=await readFile(path.join(root,'dist-docs',i?'next/index.html':'index.html'),'utf8');
            assert.match(html,/class="home-page"/);assert.match(html,/class="home-actions"/);
            assert.match(html,/Documentation versions/);assert.match(html,/Browse documentation/);
            assert.doesNotMatch(html,/<script/);
            assert.ok(html.includes('href="'+base+(i?'next/':'')+'guide/"'));
            assert.ok(html.includes('href="'+base+(i?'':'next/')+'"'));
            for(const a of values[i].hero.actions)assert.ok(html.includes('href="'+a.link+'"'));
        }
        if(process.env.LUME_BROWSER_TOOLS){
            const require=createRequire(path.resolve(process.env.LUME_BROWSER_TOOLS,'package.json'));
            const {chromium}=require('playwright-core');
            const server=createServer(async(req,res)=>{
                try{
                    const p=new URL(req.url,'http://localhost').pathname;
                    if(!p.startsWith(base)||p.includes('..'))throw new Error('path');
                    const name=p.slice(base.length)+(p.endsWith('/')?'index.html':'');
                    res.setHeader('Content-Type',name.endsWith('.css')?'text/css':'text/html');
                    res.end(await readFile(path.join(root,'dist-docs',name)));
                }catch{res.statusCode=404;res.end('Not found');}
            });
            await new Promise(r=>server.listen(0,'127.0.0.1',r));
            const origin='http://127.0.0.1:'+server.address().port;
            const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
            try{
                for(const width of [320,1280])for(const colorScheme of ['light','dark']){
                    const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width,height:800},colorScheme});
                    const page=await ctx.newPage();
                    await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
                    await page.goto(origin+base);
                    assert.equal(await page.locator('h1').textContent(),values[0].title);
                    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
                    await page.keyboard.press('Tab');assert.equal(await page.locator(':focus').textContent(),'Skip to content');
                    await page.getByRole('navigation',{name:'Documentation versions'}).locator('summary').click();
                    await page.getByRole('navigation',{name:'Documentation versions'}).getByRole('link',{name:'Starlight'}).click();
                    assert.equal(await page.locator('h1').textContent(),values[1].title);
                    await page.getByRole('article').getByRole('link',{name:'Local guide'}).click();
                    assert.equal(await page.locator('h1').textContent(),'Local guide');
                    assert.equal(await page.locator('script').count(),0);
                    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
                    await ctx.close();
                }
            }finally{await browser.close();server.close();}
        }
    }
    console.log('Pinned VitePress and Starlight homepage metadata: root/subpath collection links passed; MDX body and image/icon assets omitted');
}finally{await rm(root,{recursive:true,force:true});}
