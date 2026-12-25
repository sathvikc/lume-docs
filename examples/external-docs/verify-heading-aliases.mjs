// Reproducible installed-package migration witness. Arguments are two
// disposable consumer directories (0.30.0 and 0.31.0) and a Chrome executable.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync,spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createServer} from 'node:net';
const [old,newer,chrome]=process.argv.slice(2).map(p=>resolve(p));
const {chromium}=await import(pathToFileURL(join(newer,'node_modules/playwright/index.mjs')));
const hash=b=>createHash('sha256').update(b).digest('hex');
const api='api/render.md';
const before='function-rendertostring',after='rendertostring',oldHeading='progressive-rendering',newHeading='streaming-options';
const filler=Array.from({length:30},(_,i)=>'Paragraph '+(i+1)+': explanatory text for the migration fixture.').join('\n\n');
const oldBody='# Function: renderToString()\n\n'+filler+'\n\n## Progressive rendering\n\n[Continue reading](../index.md)\n\n'+filler;
const newBody=oldBody.replace('# Function: renderToString()','# renderToString').replace('## Progressive rendering','## Streaming options');
const aliases={[api]:{[before]:after,[oldHeading]:newHeading}};
const nav=[{title:'Guide',pages:[{file:'index.md'}]},{title:'API',directory:'api'}];
const cli=(dir,command)=>execFileSync(process.execPath,[join(dir,'node_modules/lume-docs/src/cli.js'),command],{cwd:dir,encoding:'utf8',stdio:['ignore','pipe','pipe']});
const put=async(dir,file,body)=>{await fs.mkdir(resolve(dir,file,'..'),{recursive:true});await fs.writeFile(join(dir,file),body)};
const config=async(dir,c)=>put(dir,'lume.config.mjs','export default '+JSON.stringify(c)+'\n');
const tree=async(dir)=>{
    const root=join(dir,'dist-docs');
    return Object.fromEntries(await Promise.all((await fs.readdir(root,{recursive:true,withFileTypes:true})).filter(e=>e.isFile()).map(async e=>{
        const p=join(e.parentPath,e.name);return [p.slice(root.length+1),hash(await fs.readFile(p))];
    })));
};
const page=(dir,file)=>fs.readFile(join(dir,'dist-docs',file),'utf8');
async function preview(dir,run){
    const reserved=createServer();await new Promise(r=>reserved.listen(0,'127.0.0.1',r));const port=reserved.address().port;await new Promise(r=>reserved.close(r));
    const child=spawn(process.execPath,[join(dir,'node_modules/lume-docs/src/cli.js'),'preview',String(port)],{cwd:dir,stdio:['ignore','pipe','pipe']});
    try{
        await new Promise((res,rej)=>{const timer=setTimeout(()=>rej(Error('Preview startup timeout')),10000);child.stdout.on('data',b=>{if(String(b).includes('Preview:')){clearTimeout(timer);res()}});child.once('exit',c=>{clearTimeout(timer);rej(Error('Preview exited '+c))})});
        await run('http://127.0.0.1:'+port);
    } finally {if(child.exitCode===null)await new Promise(r=>{child.once('exit',r);child.kill()})}
}
const browser=await chromium.launch({executablePath:chrome,chromiumSandbox:true});
const rows=[];let unchanged=0,canonicalChecks=0,broken=0,requests=0;
try{
for(const mode of ['github','safe'])for(const base of ['/','/project/']){
    const prefix=mode==='safe'?'user-content-':'';
    const id=s=>prefix+s;
    const baseConfig={base,headingIds:mode,search:'body',navigation:nav};
    // The strings of old H1/new H1 mirror the earlier TypeDoc title-template
    // migration evidence; this fixture is not a newly generated TypeDoc corpus.
    await fs.rm(join(old,'docs',api),{force:true});
    await put(old,'docs/legacy/render.md',oldBody);
    await put(old,'docs/index.md','# Guide\n\n[Old](legacy/render.md#'+oldHeading+')\n\n[Old title](legacy/render.md#'+before+')\n');
    await config(old,{...baseConfig,navigation:[nav[0],{title:'Legacy',directory:'legacy'}]});cli(old,'check');cli(old,'build');
    const published=await page(old,'legacy/render/index.html');
    assert(published.includes('id="'+id(oldHeading)+'"')&&published.includes('id="'+id(before)+'"'));
    await fs.rm(join(old,'docs/legacy/render.md'));
    for(const dir of [old,newer]){
        await put(dir,'docs/'+api,newBody);
        await put(dir,'docs/index.md','# Guide\n\n[Current](api/render.md#'+newHeading+')\n');
        await config(dir,baseConfig);
        cli(dir,'check');cli(dir,'build');
    }
    const a=await tree(old),b=await tree(newer);assert.deepEqual(a,b);unchanged+=Object.keys(a).length;
    assert(!(await page(old,'api/render/index.html')).includes('id="'+id(oldHeading)+'"'));
    assert(!(await page(old,'api/render/index.html')).includes('id="'+id(before)+'"'));
    // Fresh pages with both old and new authored links fail on the baseline.
    const both='# Guide\n\n[Current](api/render.md#'+newHeading+')\n\n[Old](api/render.md#'+oldHeading+')\n\n[Old title](api/render.md#'+before+')\n';
    await put(old,'docs/index.md',both);
    assert.throws(()=>cli(old,'check'),/Broken or unsafe URL/);broken++;
    if(mode==='github'){
        const overridden={...baseConfig,navigation:[nav[0],{title:'API',pages:[{file:api,headingOverrides:{[newHeading]:oldHeading,[after]:before}}]}]};
        await config(old,overridden);
        assert.throws(()=>cli(old,'check'),/Broken or unsafe URL/);broken++;
    }
    // With aliases only, canonical HTML after removing empty spans, search
    // and manifest stay byte-exact. Other files stay exactly unchanged.
    await config(newer,{...baseConfig,headingAliases:aliases});cli(newer,'check');cli(newer,'build');
    const c=await tree(newer);
    const changed=Object.keys(b).filter(k=>b[k]!==c[k]);assert.deepEqual(changed,['api/render/index.html']);
    assert.equal((await page(newer,'api/render/index.html')).replace(/<span id="[^"]+" aria-hidden="true"><\/span>/g,''),await page(old,'api/render/index.html'));
    canonicalChecks++;
    await put(newer,'docs/index.md',both);
    const moved={...baseConfig,headingAliases:aliases,redirects:{'/legacy/render/':'/api/render/','/legacy/fixed/':'/api/render/#'+id(oldHeading)}};
    await config(newer,moved);cli(newer,'check');cli(newer,'build');
    await preview(newer,async origin=>{
        const route=origin+base+'api/render/';
        for(const file of Object.keys(await tree(newer)).filter(k=>!k.startsWith('.'))){
            const url=origin+base+file.replace(/index\.html$/,'');
            const get=await fetch(url),head=await fetch(url,{method:'HEAD'});
            assert.equal(get.status,200);assert.equal(hash(Buffer.from(await get.arrayBuffer())),hash(await fs.readFile(join(newer,'dist-docs',file))));
            assert.equal(head.status,200);assert.equal(head.headers.get('content-type'),get.headers.get('content-type'));requests++;
        }
        for(const js of [false,true])for(const width of [320,1280]){
            const context=await browser.newContext({javaScriptEnabled:js,viewport:{width,height:720}});
            try{
                const page=await context.newPage();
                const scroll={};
                for(const [label,fragment] of [['old',oldHeading],['new',newHeading],['oldTitle',before],['newTitle',after]]){
                    await page.goto(route+'#'+id(fragment));
                    const observation=await page.evaluate(({alias,canonical})=>{
                        const target=document.getElementById(alias),heading=document.getElementById(canonical);
                        const r=heading.getBoundingClientRect();
                        return {scrollY:window.scrollY,top:r.top,bottom:r.bottom,exists:!!target,inside:target===heading||heading.contains(target),duplicate:[...document.querySelectorAll('[id]')].map(n=>n.id).length!==new Set([...document.querySelectorAll('[id]')].map(n=>n.id)).size,active:document.activeElement.tagName};
                    },{alias:id(fragment),canonical:id(label.endsWith('Title')?after:newHeading)});
                    assert(observation.exists&&observation.inside&&!observation.duplicate);
                    // The canonical H1 uses the pre-existing zero-height page anchor.
                    assert(observation.top>=-35&&observation.top<720);
                    if(label.endsWith('Title'))assert.equal(await page.getByRole('heading',{name:'renderToString',exact:true}).count(),1);
                    if(!label.endsWith('Title')){
                        assert.equal(await page.getByRole('heading',{name:'Streaming options',exact:true}).count(),1);
                        assert.equal(await page.locator('script').count(),0);
                        await page.keyboard.press('Tab');
                        observation.nextFocus=await page.evaluate(()=>document.activeElement.textContent.trim());
                        assert.equal(observation.nextFocus,'Continue reading');
                    }
                    scroll[label]=observation;
                }
                assert(Math.abs(scroll.old.scrollY-scroll.new.scrollY)<=35);
                assert(Math.abs(scroll.oldTitle.scrollY-scroll.newTitle.scrollY)<=35);
                // Native no-JS link activation from the guide resolves to the same target.
                await page.goto(origin+base);await page.getByRole('link',{name:'Old',exact:true}).click();
                assert.equal(page.url(),route+'#'+id(oldHeading));
                // Fixed destination works even without JS. Incoming arbitrary
                // fragments on a route-only redirect may depend on browser behavior.
                await page.goto(origin+base+'legacy/fixed/');
                await page.waitForURL(route+'#'+id(oldHeading));
                assert(await page.locator('h2[id="'+id(newHeading)+'"]').isVisible());
                await page.goto(origin+base+'legacy/render/#'+id(oldHeading));
                await page.waitForURL(url=>url.pathname===new URL(route).pathname);
                const forwarded=new URL(page.url()).hash==='#'+id(oldHeading);
                if(js)assert(forwarded);
                rows.push({mode,base,js,width,scroll:{old:scroll.old.scrollY,new:scroll.new.scrollY,oldTitle:scroll.oldTitle.scrollY,newTitle:scroll.newTitle.scrollY},nextFocus:scroll.old.nextFocus,routeOnlyForwarded:forwarded});
            }finally{await context.close()}
        }
    });
}
}finally{await browser.close()}
console.log(JSON.stringify({baselineBrokenChecks:broken,unchangedFiles:unchanged,canonicalChecks,publicGetHeadPairs:requests,browserRows:rows},null,2));
