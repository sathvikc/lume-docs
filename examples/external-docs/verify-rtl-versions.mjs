// Installed version/navigation reproduction; optional real Playwright smoke.
// Pinned licensed Arabic prose is a section excerpt; version dates and the
// other pages are synthetic fixtures, not claimed upstream book releases.
import assert from 'node:assert/strict';
import {execFileSync,spawn,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,readFile,writeFile,readdir,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import os from 'node:os';

const old=process.env.LUME_BASELINE_CLI,current=process.env.LUME_INSTALLED_CLI;
assert.ok(old,'Set LUME_BASELINE_CLI');
const ref='f01222ab7c286f478053bd39b762f3c8603e85f3',repo='Khaled-Ghallab/book-rust-ar';
const source='src/ch01-02-hello-world.md';
const pins=[[source,'219bcefab3ba95fb6f5ea5d9dec73ef5409a8445'],['LICENSE-APACHE','38634daab005dcffd47d8a68bd958c809fe2b59a'],['LICENSE-MIT','25597d5838fa4cd7ff5c3c2bb1d1b4c3731eda7f']];
const sourceUrl=f=>`https://github.com/${repo}/blob/${ref}/${f}`;
async function pinned(file,sha){
    const bytes=process.env.LUME_RTL_SOURCE?await readFile(path.join(process.env.LUME_RTL_SOURCE,path.basename(file))):execFileSync('curl',['-fsSL','--max-time','60',`https://raw.githubusercontent.com/${repo}/${ref}/${file}`],{maxBuffer:2*1024*1024});
    assert.equal(createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'),sha,file);return bytes.toString('utf8');
}
function run(cli,root,...args){const r=spawnSync(process.execPath,[cli,...args],{cwd:root,encoding:'utf8',timeout:30000});assert.ifError(r.error);assert.equal(r.status,0,r.stderr);return r.stdout.trim();}
async function snapshot(dir,prefix=''){
    const result={};for(const f of await readdir(dir,{withFileTypes:true})){if(f.isDirectory())Object.assign(result,await snapshot(path.join(dir,f.name),prefix+f.name+'/'));else result[prefix+f.name]=await readFile(path.join(dir,f.name));}return result;
}
async function freePort(){const s=createServer();await new Promise((r,j)=>{s.once('error',j);s.listen(0,'127.0.0.1',r);});const port=s.address().port;await new Promise(r=>s.close(r));return port;}
async function serve(cli,root,base,fn){
    const port=await freePort(),child=spawn(process.execPath,[cli,'preview',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
    try{await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Preview timeout')),10000);child.stdout.once('data',()=>{clearTimeout(timer);resolve();});child.once('exit',()=>{clearTimeout(timer);reject(Error('Preview exited'));});});return await fn(`http://127.0.0.1:${port}${base}`);}finally{child.kill();}
}
const text=await pinned(...pins[0]);for(const license of pins.slice(1))await pinned(...license);
const start=text.indexOf('### إعداد مجلد المشروع\n'),end=text.indexOf('<!-- Old headings.',start);assert.ok(start>=0&&end>start);
const excerpt=text.slice(start,end).trim().replace(/^### /,'# ');assert.equal((excerpt.match(/^```[a-z]+/gm)??[]).length,2);
const article=excerpt+`\n\n[المصدر](${sourceUrl(source)}) · [MIT](${sourceUrl('LICENSE-MIT')}) · [Apache-2.0](${sourceUrl('LICENSE-APACHE')})\n`;
const long='const exactLongLine = "'+('0123456789'.repeat(40))+'";';
const arabic={documentation:'التوثيق',versions:'الإصدارات',search:'بحث',searchHeading:'البحث في {title}',searchCount:'{count} نتائج',searchClear:'مسح'};
const root=await mkdtemp(path.join(os.tmpdir(),'lume-rtl-versions-'));let browser;
function config(base,rtl){
    const key=rtl?'ar':'en',latest=rtl?'٢.٠':'2.0',older=rtl?'١.٠':'1.0',group=rtl?'البدء':'Start',nested=rtl?'موضوعات':'Topics',reference=rtl?'مراجع':'Reference';
    const locale=rtl?{lang:'ar',dir:'rtl',messages:arabic}:{};
    const nav=olderVersion=>[{title:group,pages:[{file:'index.md'},{title:nested,pages:[{file:'guide.md'},...(!olderVersion?[{file:'long.md'}]:[])]}]},{title:reference,pages:[{file:'reference.md'}]}];
    return {base,title:'Rust',entry:`/${key}/`,search:'body',collections:[{label:latest,source:key+'2',entry:`/${key}/`,navigation:nav(false),...locale},{label:older,source:key+'1',entry:`/${key}/v1/`,navigation:nav(true),...locale}]};
}
async function fixture(){for(const rtl of [true,false])for(const version of [1,2]){
    const dir=path.join(root,(rtl?'ar':'en')+version);await mkdir(dir);
    await writeFile(path.join(dir,'index.md'),rtl?article:'# Hello Rust\n\nA short English control.\n');
    await writeFile(path.join(dir,'guide.md'),rtl?'# دليل\n\n## خطوات\n\nنص للتجربة.\n':'# Guide\n\n## Steps\n\nTesting text.\n');
    await writeFile(path.join(dir,'reference.md'),rtl?'# مرجع\n\nمرجع قصير.\n':'# Reference\n\nShort reference.\n');
    if(version===2)await writeFile(path.join(dir,'long.md'),(rtl?'# كود طويل\n\n## خطوات\n\n':'# Long code\n\n## Steps\n\n')+'```js\n'+long+'\n```\n\n[Guide](guide.md)\n');
}}
function staticChecks(output,c,rtl){
    const key=rtl?'ar':'en',page=output[`${key}/long/index.html`].toString(),guide=output[`${key}/guide/index.html`].toString(),search=output[`${key}/_search/index.html`].toString();
    assert.match(page,rtl?/<html lang="ar" dir="rtl">/:/<html lang="en">/);
    assert.match(page,/<nav aria-label="(?:الإصدارات|Documentation versions)" class="versions"><details><summary>/);
    assert.ok(page.includes(`href="${c.base}${key}/v1/"`));assert.ok(guide.includes(`href="${c.base}${key}/v1/guide/"`));
    assert.match(page,rtl?/<pre tabindex="0" dir="ltr">/:/<pre tabindex="0">/);
    assert.match(page,/<a class="skip"[^>]* href="#content">Skip to content<\/a>/);assert.doesNotMatch(page,/<script|<iframe/);
    assert.match(page,/<li class="nav-group"><details open>/);
    if(rtl){assert.match(page,/<span hidden id="lume-label-outline" lang="en" dir="ltr">On this page<\/span>/);assert.match(page,/<a[^>]*href="[^\"]+\/v1\/"[^>]*>١\.٠ <span lang="en" dir="ltr">\(introduction\)<\/span><\/a>/);}
    assert.match(search,/<label[^>]*for="search-query">/);assert.match(search,/aria-live="polite" role="status"/);
}
async function http(origin,output,rtl){const key=rtl?'ar':'en';for(const route of [`${key}/`,`${key}/guide/`,`${key}/long/`,`${key}/reference/`,`${key}/v1/`,`${key}/v1/guide/`,`${key}/_search/`]){
    const g=await fetch(origin+route);assert.equal(g.status,200);assert.deepEqual(Buffer.from(await g.arrayBuffer()),output[route+'index.html']);const h=await fetch(origin+route,{method:'HEAD'});assert.equal(h.status,200);assert.match(h.headers.get('content-type'),/text\/html/);
}assert.equal((await fetch(origin+'missing/')).status,404);}
async function browserSmoke(origin,rtl,width,version,base){
    const key=rtl?'ar':'en',entry=origin+key+'/',context=await browser.newContext({viewport:{width,height:720},javaScriptEnabled:false});
    try{const p=await context.newPage();p.setDefaultTimeout(6000);await p.goto(entry+'long/');
        const measure=()=>p.evaluate(()=>{const doc=document.documentElement,menu=document.querySelector('.versions ul'),pre=document.querySelector('pre'),nav=document.querySelector('.layout>nav .nav-group ul');const m=menu.getBoundingClientRect(),r=pre.getBoundingClientRect();return {viewport:doc.clientWidth,documentWidth:doc.scrollWidth,menuLeft:m.left,menuRight:m.right,menuWidth:m.width,preLeft:r.left,preRight:r.right,preClient:pre.clientWidth,preScroll:pre.scrollWidth,paddingStart:getComputedStyle(nav).paddingInlineStart,paddingEnd:getComputedStyle(nav).paddingInlineEnd,menuPosition:getComputedStyle(menu).position};});
        const closed=await measure();await p.keyboard.press('Tab');assert.equal(await p.locator('.skip').evaluate(e=>document.activeElement===e),true);assert.ok((await p.locator('.skip').boundingBox()).y>=0);
        await p.keyboard.press('Enter');assert.equal(await p.evaluate(()=>location.hash),'#content');await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>!!document.activeElement.closest('main')),true);
        await p.goto(entry+'long/');const summary=p.locator('.versions summary');await summary.focus();await p.keyboard.press('Enter');assert.equal(await summary.evaluate(e=>e.parentElement.open),true);
        const open=await measure();console.log(JSON.stringify({base,version,rtl,width,closed,open}));
        if(process.env.LUME_RTL_SCREENSHOTS&&rtl&&width===320&&base==='/')await p.screenshot({path:path.join(process.env.LUME_RTL_SCREENSHOTS,version+'-rtl-320.png')});
        await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('aria-current')),'page');await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.href),entry+'v1/');await Promise.all([p.waitForURL(entry+'v1/'),p.keyboard.press('Enter')]);
        await p.goto(entry+'long/');await p.locator('.versions summary').focus();await p.keyboard.press('Enter');
        const focusWalk=[];
        for(let i=0;i<8;i++){await p.keyboard.press('Tab');const sample=await p.evaluate(()=>{const e=document.activeElement,r=e.getBoundingClientRect(),menu=document.querySelector('.versions ul');const points=[.2,.5,.8].map(x=>document.elementFromPoint(r.left+r.width*x,r.top+r.height/2));return {text:e.textContent,inside:menu.contains(e),covered:points.filter(hit=>hit&&menu.contains(hit)&&!e.contains(hit)).length,visible:points.filter(hit=>hit&&e.contains(hit)).length};});focusWalk.push(sample);}
        console.log(JSON.stringify({focusWalk,rtl,width,base,version}));if(version==='candidate')assert.ok(focusWalk.filter(x=>!x.inside).every(x=>x.covered===0),'Open version disclosure obscures later focus');
        await p.goto(entry+'guide/');await p.locator('.versions summary').focus();await p.keyboard.press('Space');assert.equal(await p.locator('.versions details').evaluate(e=>e.open),true);await p.keyboard.press('Tab');await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.href),entry+'v1/guide/');await Promise.all([p.waitForURL(entry+'v1/guide/'),p.keyboard.press('Enter')]);
        await p.goto(entry+'long/');const ref=p.locator('.layout>nav>ul>li.nav-group').last().locator('summary').first();assert.equal(await ref.evaluate(e=>e.parentElement.open),false);await ref.focus();await p.keyboard.press('Enter');assert.equal(await ref.evaluate(e=>e.parentElement.open),true);await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.href),entry+'reference/');assert.equal(await p.getByRole('navigation',{name:'On this page'}).count(),1);
        await p.goto(entry+'_search/');assert.equal(await p.locator('#search-controls').evaluate(e=>e.hidden),true);assert.ok(await p.locator('#search-results li:visible').count()>0);
        return {closed,open,nativeKeyboard:true,staticSearch:true};
    }finally{await context.close();}
}
async function searchSmoke(origin,rtl,width){const key=rtl?'ar':'en',entry=origin+key+'/',context=await browser.newContext({viewport:{width,height:720}});
    try{const p=await context.newPage();p.setDefaultTimeout(6000);await p.goto(entry+'_search/');const input=p.locator('#search-query'),status=p.locator('#search-status');await input.waitFor({state:'visible'});const initial=await p.locator('#search-results li:visible').count();assert.ok(initial>0);
        await input.fill(rtl?'خطوات':'Steps');assert.ok(await p.locator('#search-results li:visible').count()>0);const hit=await status.textContent();if(rtl){assert.match(hit,/نتائج/);assert.equal(await status.getAttribute('lang'),'ar');assert.equal(await status.getAttribute('dir'),'rtl');assert.equal(await input.evaluate(e=>getComputedStyle(e).direction),'rtl');}
        await input.fill('zz-no-result-7819');assert.equal(await p.locator('#search-results li:visible').count(),0);assert.match(await status.textContent(),/No matching/);if(rtl){assert.equal(await status.getAttribute('lang'),'en');assert.equal(await status.getAttribute('dir'),'ltr');assert.equal(await input.evaluate(e=>getComputedStyle(e).direction),'ltr');}
        await input.focus();await p.keyboard.press('Tab');assert.equal(await p.locator('#search-clear').evaluate(e=>document.activeElement===e),true);await p.keyboard.press('Enter');assert.equal(await input.inputValue(),'');assert.equal(await input.evaluate(e=>document.activeElement===e),true);assert.equal(await p.locator('#search-results li:visible').count(),initial);return {initial,hit,emptyFallback:true,clearRefocus:true};
    }finally{await context.close();}}
try{await fixture();if(process.env.LUME_PLAYWRIGHT){assert.ok(process.env.LUME_CHROMIUM);const {chromium}=await import(pathToFileURL(process.env.LUME_PLAYWRIGHT));browser=await chromium.launch({executablePath:process.env.LUME_CHROMIUM,headless:true});console.log(JSON.stringify({browser:browser.version()}));}
    for(const base of ['/','/project/'])for(const rtl of [true,false]){
        const cfg=config(base,rtl);await writeFile(path.join(root,'lume.config.mjs'),'export default '+JSON.stringify(cfg));run(old,root,'check');run(old,root,'build');const before=await snapshot(path.join(root,'dist-docs'));staticChecks(before,cfg,rtl);
        for(const [cli,version] of [[old,'baseline'],...(current?[[current,'candidate']]:[])]){
            if(version==='candidate'){run(cli,root,'check');run(cli,root,'build');const after=await snapshot(path.join(root,'dist-docs'));staticChecks(after,cfg,rtl);assert.deepEqual(Object.keys(after).sort(),Object.keys(before).sort());const changed=Object.keys(before).filter(f=>!before[f].equals(after[f]));assert.deepEqual(changed,['_lume/site.css']);console.log(JSON.stringify({base,rtl,files:Object.keys(after).length,changed}));}
            const output=await snapshot(path.join(root,'dist-docs'));await serve(cli,root,base,async origin=>{await http(origin,output,rtl);if(!browser)return;for(const width of [320,1280]){const result=await browserSmoke(origin,rtl,width,version,base);const search=await searchSmoke(origin,rtl,width);console.log(JSON.stringify({base,version,rtl,width,nativeKeyboard:result.nativeKeyboard,staticSearch:result.staticSearch,...search}));if(version==='candidate'){assert.ok(result.open.menuLeft>=-1&&result.open.menuRight<=width+1,'version menu out of viewport');assert.ok(result.closed.documentWidth<=width+1&&result.open.documentWidth<=width+1,'document horizontal overflow');assert.ok(result.closed.preScroll>result.closed.preClient,'long code must scroll internally');assert.ok(result.closed.preLeft>=-1&&result.closed.preRight<=width+1);}}});
        }
    }
}finally{await browser?.close();await rm(root,{recursive:true,force:true});}
