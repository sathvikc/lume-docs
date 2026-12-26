// Real installed static builds from examples/lume-js-docs/import-all.mjs.
// No JS in reading pages, no browser extension, no changes to source inputs.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const [old,current,root,sub,results]=process.argv.slice(2).map(x=>path.resolve(x));
assert.ok(old&&current&&root&&sub&&results&&process.env.PLAYWRIGHT_CORE&&process.env.CHROMIUM);
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
const rows=[],parity=[];
async function hash(dir,relative=''){
    const out={};for(const entry of await readdir(path.join(dir,relative),{withFileTypes:true})){
        const name=path.join(relative,entry.name);
        if(entry.isDirectory())Object.assign(out,await hash(dir,name));
        else out[name]=createHash('sha256').update(await readFile(path.join(dir,name))).digest('hex');
    }return out;
}
async function serve(dir,base,fn){
    const s=createServer(async(req,res)=>{try{
        const pathname=new URL(req.url,'http://localhost').pathname;
        if(!pathname.startsWith(base))throw Error('Unexpected mount');
        const route=pathname.slice(base.length),file=path.join(dir,route.endsWith('/')||!route?route+'index.html':route);
        res.setHeader('content-type',file.endsWith('.css')?'text/css':file.endsWith('.js')?'text/javascript':'text/html');
        res.end(await readFile(file));
    }catch{res.statusCode=404;res.end();}});
    await new Promise(r=>s.listen(0,'127.0.0.1',r));
    try{return await fn('http://127.0.0.1:'+s.address().port+base);}finally{await new Promise(r=>s.close(r));}
}
async function walk(origin,base,version,route,width,scheme,js){
    const ctx=await browser.newContext({viewport:{width,height:760},colorScheme:scheme,javaScriptEnabled:js});
    try{
        const page=await ctx.newPage();await page.goto(origin+route);const menu=page.locator('.versions details'),summary=menu.locator('summary');
        assert.equal(await menu.evaluate(e=>e.open),false);
        await summary.focus();await page.keyboard.press('Enter');assert.equal(await menu.evaluate(e=>e.open),true);
        const count=await menu.locator('li a').count();assert.equal(count,10);
        await page.keyboard.press('Escape');const escapeCloses=!(await menu.evaluate(e=>e.open));if(escapeCloses){await summary.focus();await page.keyboard.press('Enter');} // record native behavior; not a popover
        const samples=[];
        for(let i=0;i<count+16;i++){
            await page.keyboard.press('Tab');
            const sample=await page.evaluate(()=>{
                const e=document.activeElement,m=document.querySelector('.versions ul'),r=e.getBoundingClientRect();
                const points=[.2,.5,.8].map(x=>document.elementFromPoint(r.left+r.width*x,r.top+r.height/2));
                return {text:e.textContent.trim().slice(0,90),tag:e.tagName,menu:m.contains(e),covered:points.filter(hit=>hit&&m.contains(hit)&&!e.contains(hit)).length,centerCovered:Boolean(points[1]&&m.contains(points[1])&&!e.contains(points[1])),focusVisible:e.matches(':focus-visible'),documentWidth:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth};
            });
            samples.push(sample);
            if(i===count&&route==='docs/'&&base==='/'&&width===320&&scheme==='light'&&!js&&process.env.SCREENSHOTS)await page.screenshot({path:path.join(process.env.SCREENSHOTS,version+'.png')});
        }
        const outside=samples.filter(x=>!x.menu);
        assert.ok(outside.every(x=>x.focusVisible)); // keyboard focus remains visible by selector
        if(version==='candidate')assert.ok(outside.every(x=>x.covered===0),'Menu covers subsequent focus');
        assert.ok(samples.every(x=>x.documentWidth<=x.viewport+1),'Unexpected document reflow');
        // Reverse actual Tab sequence to the disclosure and close using the native key.
        for(let i=0;i<count+16;i++)await page.keyboard.press('Shift+Tab');
        assert.equal(await summary.evaluate(e=>document.activeElement===e),true);
        await page.keyboard.press('Space');assert.equal(await menu.evaluate(e=>e.open),false);
        const record={base,version,route,width,scheme,js,escapeCloses,controls:outside.length,covered:outside.filter(x=>x.covered).length,centerCovered:outside.filter(x=>x.centerCovered).length,samples};
        rows.push({...record,samples:undefined,coveredLabels:outside.filter(x=>x.covered).map(x=>x.text)});console.log(JSON.stringify(record));
    }finally{await ctx.close();}
}
try{
    for(const [base,project] of [['/',root],['/lume-js/',sub]]){
        let previous;
        for(const [version,cli] of [['baseline',old],['candidate',current]]){
            for(const cmd of ['check','build']){
                const r=spawnSync(process.execPath,[cli,cmd],{cwd:project,encoding:'utf8',timeout:60000});assert.equal(r.status,0,r.stderr);
            }
            const output=path.join(project,'dist-docs'),snapshot=await hash(output);
            if(previous){assert.deepEqual(Object.keys(snapshot).sort(),Object.keys(previous).sort());const changed=Object.keys(snapshot).filter(k=>snapshot[k]!==previous[k]);assert.deepEqual(changed,['_lume/site.css']);parity.push({base,files:Object.keys(snapshot).length,changed});}else previous=snapshot;
            await serve(output,base,async origin=>{
                for(const route of ['docs/','docs/2.6/'])for(const width of [320,1280])for(const scheme of ['light','dark'])for(const js of [false,true])await walk(origin,base,version,route,width,scheme,js);
            });
        }
    }
    assert.ok(rows.some(r=>r.version==='baseline'&&r.centerCovered>0),'Baseline defect not reproduced');
    await writeFile(results,JSON.stringify({browser:browser.version(),parity,rows},null,2)+'\n');
}finally{await browser.close();}
