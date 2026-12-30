// Development-only actual Chromium and axe-core smoke. No audit tools ship
// with the package or generated sites, and no WCAG certification is implied.
import assert from 'node:assert/strict';
import {spawn,spawnSync,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,readFile,writeFile,cp,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';

const cli=process.env.LUME_INSTALLED_CLI;
assert.ok(cli&&process.env.LUME_PLAYWRIGHT&&process.env.LUME_CHROMIUM&&process.env.LUME_AXE,'Set installed CLI, Playwright, Chromium and axe.min.js paths');
const axe=await readFile(process.env.LUME_AXE,'utf8');
assert.equal(createHash('sha256').update(axe).digest('hex'),'29348999450cdf2849a8e70b7912fc2da85a849da39c0d0d5394f51d4a9ed95c');
const {chromium}=await import(pathToFileURL(process.env.LUME_PLAYWRIGHT));
const browser=await chromium.launch({executablePath:process.env.LUME_CHROMIUM,headless:true});
const repo=fileURLToPath(new URL('../../',import.meta.url)),prefix=path.resolve(path.dirname(cli),'../../..');
const temp=await mkdtemp(path.join(prefix,'lume-a11y-'));
const cases=[];
const tags=['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22a','wcag22aa'];
function run(root,base,...args){const r=spawnSync(process.execPath,[cli,...args],{cwd:root,env:{...process.env,LUME_DOCS_BASE:base},encoding:'utf8',timeout:30000});assert.ifError(r.error);assert.equal(r.status,0,r.stderr);return r.stdout.trim();}
async function freePort(){const server=createServer();await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r);});const port=server.address().port;await new Promise(r=>server.close(r));return port;}
async function serve(root,base,fn){const port=await freePort(),child=spawn(process.execPath,[cli,'preview',String(port)],{cwd:root,env:{...process.env,LUME_DOCS_BASE:base},stdio:['ignore','pipe','pipe']});try{
    await new Promise((r,j)=>{const timer=setTimeout(()=>j(Error('Preview timeout')),10000);child.stdout.once('data',()=>{clearTimeout(timer);r();});child.once('exit',()=>{clearTimeout(timer);j(Error('Preview exited'));});});return await fn(`http://127.0.0.1:${port}${base}`);
}finally{child.kill();}}
async function scan(p,site,base,route,width,theme,state='initial'){
    if(state==='initial')await p.goto(p.origin+route);
    await p.evaluate(axe);const result=await p.evaluate(tags=>window.axe.run(document,{runOnly:{type:'tag',values:tags},resultTypes:['violations','incomplete']}),tags);
    const viewport=await p.evaluate(()=>{
        const info=selector=>{const e=document.querySelector(selector);if(!e)return undefined;const r=e.getBoundingClientRect(),c=getComputedStyle(e);return {left:r.left,right:r.right,width:r.width,client:e.clientWidth,scroll:e.scrollWidth,align:c.alignItems,overflow:c.overflowX};};
        return {width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,inner:innerWidth,layout:info('.layout'),main:info('main'),pre:info('pre'),table:info('table'),frame:info('iframe')};
    });
    const compact=list=>list.map(rule=>({id:rule.id,impact:rule.impact,nodes:rule.nodes.map(node=>({target:node.target,html:node.html.slice(0,240),failure:node.failureSummary?.slice(0,600)}))}));
    if(process.env.LUME_A11Y_MANUAL==='1')assert.ok(viewport.scroll<=viewport.width+1,'Horizontal overflow: '+site+' '+route);
    const row={site,base,route,width,theme,state,viewport,violations:compact(result.violations),incomplete:result.incomplete.map(r=>({id:r.id,nodes:r.nodes.length,targets:r.nodes.map(n=>n.target)})),axe:result.testEngine.version};cases.push(row);
    if(process.env.LUME_A11Y_RESOLVE_CONTRAST==='1'){
        // axe may leave offscreen table cells incomplete. Independently
        // sample their actual solid computed text/background colors; do not
        // relabel the automated incomplete result as a pass.
        const targets=result.incomplete.filter(r=>r.id==='color-contrast').flatMap(r=>r.nodes.map(n=>n.target));
        row.manualContrast=await p.evaluate(targets=>{
            const rgb=s=>{const m=s.match(/^rgb\((\d+), (\d+), (\d+)\)$/);return m?m.slice(1).map(Number):null;};
            const lum=c=>c.map(v=>{const x=v/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0);
            const background=e=>{for(let n=e;n;n=n.parentElement){const c=getComputedStyle(n);if(c.backgroundImage!=='none'||c.opacity!=='1')return null;if(c.backgroundColor==='rgba(0, 0, 0, 0)')continue;return rgb(c.backgroundColor);}return null;};
            return targets.map(target=>{
                if(target.length!==1)return {target,unresolved:true};
                const e=document.querySelector(target[0]);if(!e||!['TD','TH'].includes(e.tagName))return {target,unresolved:true};
                const samples=[e,...e.querySelectorAll('*')].filter(n=>[...n.childNodes].some(c=>c.nodeType===Node.TEXT_NODE&&c.textContent.trim())).map(n=>{
                    const fg=rgb(getComputedStyle(n).color),bg=background(n);if(!fg||!bg)return null;const a=lum(fg),b=lum(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
                });
                return {target,samples:samples.length,minimum:samples.length&&samples.every(Number.isFinite)?Math.min(...samples):null};
            });
        },targets);
        for(const contrast of row.manualContrast)if(contrast.minimum!=null)assert.ok(contrast.minimum>=4.5,'Computed contrast below 4.5: '+JSON.stringify(contrast));
    }
    console.log(JSON.stringify(row));
}
async function manual(p,site,base,route,width,theme){
    const selected=width===320&&((site==='own'&&['reference/','examples/counter/'].includes(route))||site==='external-custom-alignment'||(base==='/'&&theme==='light'&&route.endsWith('_search/')));
    if(!selected)return;
    await p.goto(p.origin+route);
    const row={manual:true,site,base,route,width,theme,scrollers:[]};
    if(route.endsWith('_search/')){
        const input=p.locator('#search-query'),clear=p.locator('#search-clear'),status=p.locator('#search-status');await input.waitFor({state:'visible'});
        assert.ok((await input.evaluate(e=>[...e.labels].map(l=>l.textContent.trim()).join(' '))).length>0);
        const count=await p.locator('#search-results li:visible').count();assert.ok(count>0);
        await input.fill(site==='own'?'configuration':'المشروع');assert.ok(await p.locator('#search-results li:visible').count()>0);
        await input.fill('zz-no-match-7810');assert.equal(await p.locator('#search-results li:visible').count(),0);assert.match(await status.textContent(),/No matching/);
        await input.focus();await p.keyboard.press('Tab');assert.equal(await clear.evaluate(e=>document.activeElement===e),true);await p.keyboard.press('Enter');assert.equal(await input.inputValue(),'');assert.equal(await input.evaluate(e=>document.activeElement===e),true);assert.equal(await p.locator('#search-results li:visible').count(),count);
        row.searchClear=true;
    }else{
        if(site==='own'&&base==='/'&&theme==='light'&&route==='reference/'&&process.env.LUME_A11Y_SCREENSHOTS)await p.screenshot({path:path.join(process.env.LUME_A11Y_SCREENSHOTS,'own-reference-after.png')});
        await p.keyboard.press('Tab');assert.equal(await p.locator('.skip').evaluate(e=>document.activeElement===e),true);assert.ok((await p.locator('.skip').boundingBox()).y>=0);
        await p.keyboard.press('Enter');assert.equal(await p.evaluate(()=>location.hash),'#content');await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>!!document.activeElement.closest('main')),true);row.skip=true;
        for(const locator of await p.locator('main pre, main table').all()){
            const geometry=await locator.evaluate(e=>({tag:e.tagName,client:e.clientWidth,scroll:e.scrollWidth,dir:getComputedStyle(e).direction,tab:e.tabIndex}));
            if(geometry.scroll<=geometry.client+1)continue;
            assert.equal(geometry.tab,0);await locator.focus();const h=await locator.elementHandle(),before=await locator.evaluate(e=>e.scrollLeft);
            await p.keyboard.press(geometry.dir==='rtl'?'ArrowLeft':'ArrowRight');
            await p.waitForFunction(({e,before})=>Math.abs(e.scrollLeft-before)>0,{e:h,before},{timeout:1500});
            const focus=await locator.evaluate(e=>({visible:e.matches(':focus-visible'),width:parseFloat(getComputedStyle(e).outlineWidth)}));assert.equal(focus.visible,true);assert.ok(focus.width>=3);
            row.scrollers.push({...geometry,offset:await locator.evaluate(e=>e.scrollLeft),focus});
        }
        assert.ok(row.scrollers.length>0);
        if(route==='examples/counter/'){
            const frame=p.frameLocator('iframe'),up=frame.getByRole('button',{name:'Add one'}),reset=frame.getByRole('button',{name:'Reset'}),value=frame.locator('#value');
            assert.equal(await p.locator('iframe').getAttribute('title'),'Counter with increment and reset');await up.focus();await p.keyboard.press('Space');assert.equal(await value.textContent(),'1');await reset.focus();await p.keyboard.press('Enter');assert.equal(await value.textContent(),'0');row.counter=true;
        }
    }
    row.contrast=await p.evaluate(()=>{
        const rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number),light=s=>rgb(s).map(v=>{const x=v/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0),background=e=>{for(let n=e;n;n=n.parentElement){const c=getComputedStyle(n).backgroundColor;if(c!=='rgba(0, 0, 0, 0)'&&c!=='transparent')return c;}return 'rgb(255,255,255)';};
        const selectors=['main h1','article p','main article a','pre code','table td','header .search-link','nav a[aria-current=page]','#search-query','#search-status'];
        return selectors.flatMap(selector=>{const e=document.querySelector(selector);if(!e)return [];const fg=getComputedStyle(e).color,bg=background(e),a=light(fg),b=light(bg);return [{selector,fg,bg,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)}];});
    });
    for(const sample of row.contrast)assert.ok(sample.ratio>=4.5,sample.selector+' contrast');
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1&&Math.abs(window.scrollX)<=1));
    console.log(JSON.stringify(row));
}

async function audit(root,site,routes){
    for(const base of ['/','/project/']){
        assert.match(run(root,base,'check'),/check:/);assert.match(run(root,base,'build'),/build:/);
        await serve(root,base,async origin=>{
            for(const width of [320,1280])for(const theme of ['light','dark']){
                const context=await browser.newContext({viewport:{width,height:760},colorScheme:theme});
                try{const p=await context.newPage();p.origin=origin;
                    for(const route of routes){
                        await scan(p,site,base,route,width,theme);
                        if(route.endsWith('_search/')){
                            await p.locator('#search-query').fill('no-match-xyzz7810');await scan(p,site,base,route,width,theme,'empty');
                        }
                        if(process.env.LUME_A11Y_MANUAL==='1')await manual(p,site,base,route,width,theme);
                    }
                }finally{await context.close();}
            }
        });
    }
}
const externalSources=[
    {lang:'en',repo:'rust-lang/book',ref:'0dc9b6b273e51160f839868c1b8287a4e4221cec',sha:'a70b2db6d39201822c1e77379dca127d19e446d2',heading:'Project Directory Setup',label:'English',dir:'ltr'},
    {lang:'ar',repo:'Khaled-Ghallab/book-rust-ar',ref:'f01222ab7c286f478053bd39b762f3c8603e85f3',sha:'219bcefab3ba95fb6f5ea5d9dec73ef5409a8445',heading:'إعداد مجلد المشروع',label:'العربية',dir:'rtl'}
];
async function pinned(spec,file,sha){
    const bytes=process.env.LUME_A11Y_SOURCE?await readFile(path.join(process.env.LUME_A11Y_SOURCE,spec.lang,path.basename(file))):execFileSync('curl',['-fsSL','--max-time','60',`https://raw.githubusercontent.com/${spec.repo}/${spec.ref}/${file}`],{maxBuffer:2*1024*1024});
    assert.equal(createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'),sha,file);return bytes.toString('utf8');
}
async function externalFixture(root){
    await mkdir(root);
    const collections=[];
    for(const spec of externalSources){
        const file='src/ch01-02-hello-world.md',source=await pinned(spec,file,spec.sha);
        await pinned(spec,'LICENSE-APACHE','38634daab005dcffd47d8a68bd958c809fe2b59a');await pinned(spec,'LICENSE-MIT','25597d5838fa4cd7ff5c3c2bb1d1b4c3731eda7f');
        const start=source.indexOf('### '+spec.heading+'\n'),end=source.indexOf('<!-- Old headings.',start);assert.ok(start>=0&&end>start);
        const text=source.slice(start,end).trim().replace(/^### /,'# '),link=f=>`https://github.com/${spec.repo}/blob/${spec.ref}/${f}`;assert.equal((text.match(/^```[a-z]+/gm)??[]).length,2);
        await mkdir(path.join(root,spec.lang));
        await writeFile(path.join(root,spec.lang,'index.md'),text+`\n\n[${spec.lang==='ar'?'المصدر':'Source'}](${link(file)}) · [MIT](${link('LICENSE-MIT')}) · [Apache-2.0](${link('LICENSE-APACHE')})\n`);
        await writeFile(path.join(root,spec.lang,'stress.md'),(spec.lang==='ar'?'# اختبار العرض\n\n## خطوات\n':'# Reflow stress\n\n## Steps\n')+'\n```js\nconst exactLongLine = "'+('0123456789'.repeat(40))+'";\n```\n\n| A | B |\n| - | - |\n| '+('0123456789'.repeat(32))+' | Two |\n');
        collections.push({label:spec.label,source:spec.lang,entry:`/${spec.lang}/`,lang:spec.lang,dir:spec.dir,versioned:false,navigation:[{title:spec.lang==='ar'?'البدء':'Start',pages:[{file:'index.md'},{file:'stress.md'}]}],...(spec.lang==='ar'?{messages:{documentation:'التوثيق',siteLinks:'اللغات',search:'بحث',searchHeading:'البحث في {title}',searchCount:'{count} نتائج',searchClear:'مسح'}}:{})});
    }
    const config={title:'Rust',entry:'/en/',search:'body',collections,theme:{links:externalSources.map(s=>({text:s.label,href:`/${s.lang}/`,lang:s.lang,dir:s.dir}))}};
    await writeFile(path.join(root,'alignment.css'),'.layout{align-items:start}\n');
    const write=custom=>writeFile(path.join(root,'lume.config.mjs'),'const config='+JSON.stringify(config)+'; export default {...config,base:process.env.LUME_DOCS_BASE??"/",theme:{...config.theme'+(custom?',css:"alignment.css"':'')+'}};');
    await write(false);return write;
}

try{
    console.log(JSON.stringify({browser:browser.version(),axeSHA256:createHash('sha256').update(axe).digest('hex')}));
    if(process.env.LUME_A11Y_OWN_ONLY!=='0'){
        const own=path.join(temp,'own');await mkdir(own);for(const p of ['content','site','lume.config.mjs','vendor/lume-js'])await cp(path.join(repo,p),path.join(own,p),{recursive:true});
        await audit(own,'own',['','guide/install/','guide/navigation/','reference/','examples/counter/','_search/']);
    }
    if(process.env.LUME_A11Y_EXTERNAL==='1'){
        const external=path.join(temp,'external'),configure=await externalFixture(external);
        await audit(external,'external-default',['en/','ar/','ar/_search/']);
        await configure(true);await audit(external,'external-custom-alignment',['en/stress/','ar/stress/']);
    }
}finally{
    const groups={};for(const row of cases)for(const rule of row.violations){const key=row.site+':'+rule.id;groups[key]??={cases:0,nodes:0};groups[key].cases++;groups[key].nodes+=rule.nodes.length;}
    console.log(JSON.stringify({summary:{scans:cases.length,groups,overflow:cases.filter(r=>r.viewport.scroll>r.viewport.width+1).map(r=>({site:r.site,route:r.route,base:r.base,width:r.width,theme:r.theme,scroll:r.viewport.scroll}))}}));
    await browser.close();await rm(temp,{recursive:true,force:true});
}
