// Actual foreground browser refresh on the frozen large versioned site.
// Separate from CLI timings so browser work cannot skew those samples.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {cp,mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
const [root,sub,cli,output]=process.argv.slice(2);
assert.ok(root&&sub&&cli&&output&&process.env.PLAYWRIGHT_CORE&&process.env.CHROMIUM);
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
const rows=[],delay=ms=>new Promise(r=>setTimeout(r,ms));
async function port(){const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
async function wait(fn){const deadline=performance.now()+30000;while(!await fn()){assert.ok(performance.now()<deadline,'Timeout');await delay(25);}}
try{
    for(const [base,input] of [['/',root],['/lume-js/',sub]]){
        const project=await mkdtemp(path.join(os.tmpdir(),'lume-watch-browser-')),p=await port();
        const origin='http://127.0.0.1:'+p+base,context=await browser.newContext(),staticContext=await browser.newContext({javaScriptEnabled:false});
        let child;
        try{
            await cp(path.join(input,'content'),path.join(project,'content'),{recursive:true});
            const config=(await readFile(path.join(input,'lume.config.mjs'),'utf8')).replace('export default {','export default {\n  "search": "body",');
            await writeFile(path.join(project,'lume.config.mjs'),config);
            const file=path.join(project,'content/latest/docs/README.md'),original=await readFile(file,'utf8');
            let stdout='',stderr='';child=spawn(process.execPath,[path.resolve(cli),'preview',String(p),'--watch'],{cwd:project,stdio:['ignore','pipe','pipe']});
            child.stdout.on('data',d=>stdout+=d);child.stderr.on('data',d=>stderr+=d);await wait(()=>stdout.includes('Preview: '));
            const current=await context.newPage(),archived=await context.newPage(),search=await context.newPage(),staticPage=await staticContext.newPage(),errors=[],external=[];
            for(const page of [current,archived,search,staticPage]){
                page.on('pageerror',e=>errors.push(e.message));
                await page.route('**/*',route=>{if(!route.request().url().startsWith(origin)){external.push(route.request().url());return route.abort();}return route.continue();});
            }
            const url=origin+'docs/?author=1#when-it-fits';
            await current.goto(url);await archived.goto(origin+'docs/2.6/');await search.goto(origin+'docs/_search/');await staticPage.goto(url);
            await current.bringToFront();const archivedText=await archived.locator('article').textContent(),changed='LumeWatchBrowserMarker';
            let reloads=0;current.on('framenavigated',f=>{if(f===current.mainFrame())reloads++;});
            const t=performance.now();await writeFile(file,original.replace('# Lume.js documentation','# Lume.js documentation\n\n'+changed));
            await current.getByText(changed,{exact:true}).waitFor({timeout:15000});
            const visibleMs=performance.now()-t;assert.equal(current.url(),url);
            assert.equal(await archived.locator('article').textContent(),archivedText);
            assert.equal(await staticPage.getByText(changed,{exact:true}).count(),0);
            await staticPage.reload();assert.equal(await staticPage.getByText(changed,{exact:true}).count(),1);
            await search.reload();const inputField=search.locator('#search-query');await inputField.fill(changed);
            assert.ok(await search.locator('#search-results li:visible').count()>0);
            await current.bringToFront();
            const before=reloads;await writeFile(file,original+'\n[Invalid](missing-watch-browser.md)\n');await wait(()=>stderr.includes('Preview rebuild failed'));
            await delay(1500);assert.equal(reloads,before);assert.equal(await current.getByText(changed,{exact:true}).count(),1);
            const repair=performance.now();await writeFile(file,original);await current.getByText(changed,{exact:true}).waitFor({state:'detached',timeout:15000});
            assert.equal(current.url(),url);assert.equal(errors.length,0);assert.equal(external.length,0);
            rows.push({base,visibleMs,repairMs:performance.now()-repair,hashAndQuery:true,archiveUnchanged:true,manualSearch:true,noJsManual:true,failedReloads:0,pageErrors:errors.length,externalRequests:external.length});
            console.log(JSON.stringify(rows.at(-1)));
        }finally{
            await context.close();await staticContext.close();
            if(child){child.kill('SIGTERM');await new Promise(r=>child.exitCode!==null?r():child.once('exit',r));}await rm(project,{recursive:true,force:true});
        }
    }
    await writeFile(output,JSON.stringify({browser:browser.version(),rows},null,2)+'\n');
}finally{await browser.close();}
