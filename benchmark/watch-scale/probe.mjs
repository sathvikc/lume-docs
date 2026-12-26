// Actual installed CLI on an imported pinned ten-version Lume.js site.
// All edits are made in temporary copies; no original source is altered.
import assert from 'node:assert/strict';
import {cp,mkdtemp,readFile,writeFile,readdir,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {createHash} from 'node:crypto';
import path from 'node:path';
import os from 'node:os';
import {performance} from 'node:perf_hooks';
const [root,sub,cli,output,label]=process.argv.slice(2);
assert.ok(root&&sub&&cli&&output&&label);
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function snapshot(dir,relative=''){
    const result={};for(const f of await readdir(path.join(dir,relative),{withFileTypes:true})){
        const name=path.join(relative,f.name);if(f.isDirectory())Object.assign(result,await snapshot(dir,name));else result[name]=createHash('sha256').update(await readFile(path.join(dir,name))).digest('hex');
    }return result;
}
async function port(){const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const p=server.address().port;await new Promise(r=>server.close(r));return p;}
async function waitUntil(fn,timeout=30000){const deadline=performance.now()+timeout;while(!await fn()){assert.ok(performance.now()<deadline,'Preview condition timed out');await delay(20);}}
async function rss(pid){try{return Number((await readFile('/proc/'+pid+'/status','utf8')).match(/^VmRSS:\s+(\d+)/m)[1]);}catch{return null;}}
const digest=value=>createHash('sha256').update(JSON.stringify(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)))).digest('hex');
const cases=[];
for(const [base,input] of [['/',root],['/lume-js/',sub]]){
    const project=await mkdtemp(path.join(os.tmpdir(),'lume-watch-scale-'));
    let child;
    try{
        await cp(path.join(input,'content'),path.join(project,'content'),{recursive:true});
        const configFile=path.join(project,'lume.config.mjs');
        const raw=await readFile(path.join(input,'lume.config.mjs'),'utf8');
        // Opt into the actual body index like a normal docs author.
        const config=raw.replace('export default {','export default {\n  "search": "body",\n  "theme": {"css": "watch-theme.css"},');
        const cssFile=path.join(project,'watch-theme.css'),originalCss=':root{--accent:#155e75}\n';await writeFile(cssFile,originalCss);
        await writeFile(configFile,config);
        const file=path.join(project,'content/latest/docs/README.md'),original=await readFile(file,'utf8'),out=path.join(project,'dist-docs');
        const archiveFile='docs/2.6/index.html',p=await port(),origin='http://127.0.0.1:'+p+base;
        const start=performance.now(),messages=[];let stdout='',stderr='';
        child=spawn(process.execPath,[path.resolve(cli),'preview',String(p),'--watch'],{cwd:project,stdio:['ignore','pipe','pipe']});
        for(const [stream,kind] of [[child.stdout,'stdout'],[child.stderr,'stderr']])stream.on('data',data=>{
            if(kind==='stdout')stdout+=data;else stderr+=data;
            messages.push({kind,text:String(data),time:performance.now()});
        });
        const count=()=> (stdout.match(/Preview rebuilt:/g)??[]).length;
        await waitUntil(()=>stdout.includes('Preview: '),60000);
        const startupMs=performance.now()-start,rssInitial=await rss(child.pid);
        const initial=await snapshot(out),archiveHash=initial[archiveFile];assert.ok(archiveHash);
        const get=async route=>{const res=await fetch(origin+route,{cache:'no-store'});assert.equal(res.status,200);return {text:await res.text(),revision:res.headers.get('x-lume-preview-revision')};};
        const prev=await get('docs/');assert.ok(prev.revision);
        const edits=[];
        for(const [i,token] of ['LumeWatchAlpha','LumeWatchBravo','LumeWatchCharlie','LumeWatchDelta'].entries()){
            const n=count(),t=performance.now();await writeFile(file,original.replace('# Lume.js documentation','# Lume.js documentation\n\n'+token));
            await waitUntil(()=>count()>n);
            const rebuilt=performance.now()-t,page=await get('docs/'),search=await get('docs/_search/'),archive=await get('docs/2.6/');
            assert.ok(page.text.includes(token)&&search.text.includes(token)&&!archive.text.includes(token));assert.notEqual(page.revision,prev.revision);
            const observed=performance.now()-t,files=await snapshot(out);
            edits.push({edit:i+1,writeToRebuildMs:rebuilt,writeToVerifiedHttpMs:observed,rssKiB:await rss(child.pid),outputHash:digest(files)});
            assert.equal(files[archiveFile],archiveHash);
            await delay(80);
        }
        const valid=await snapshot(out),n=count(),errors=(stderr.match(/Preview rebuild failed/g)??[]).length;
        await writeFile(file,original+'\n[Invalid](nonexistent-watch-scale.md)\n');
        await waitUntil(()=>(stderr.match(/Preview rebuild failed/g)??[]).length>errors);
        assert.equal(count(),n);assert.deepEqual(await snapshot(out),valid);
        const repair=performance.now();await writeFile(file,original);await waitUntil(()=>count()>n);
        const repairMs=performance.now()-repair;assert.deepEqual(await snapshot(out),initial);
        // An unchanged (cached) FAQ link points to the edited real heading.
        const target=path.join(project,'content/latest/docs/guides/installation.md'),targetText=await readFile(target,'utf8');
        assert.ok(targetText.includes('### Using more than one entry point'));
        const beforeHeading=count(),headingErrors=(stderr.match(/Preview rebuild failed/g)??[]).length;
        await writeFile(target,targetText.replace('### Using more than one entry point','### Renamed entry point heading'));
        await waitUntil(()=>(stderr.match(/Preview rebuild failed/g)??[]).length>headingErrors);
        assert.match(stderr,/using-more-than-one-entry-point/);assert.equal(count(),beforeHeading);assert.deepEqual(await snapshot(out),initial);
        await writeFile(target,targetText);await waitUntil(()=>count()>beforeHeading);assert.deepEqual(await snapshot(out),initial);
        // A configured external theme asset changes, even when every Markdown
        // input is unchanged. The new stylesheet must be published and the
        // older content-addressed file removed from the committed output.
        const oldCss=Object.keys(initial).find(f=>f.startsWith('_lume/custom-')&&f.endsWith('.css'));assert.ok(oldCss);
        const beforeCss=count();await writeFile(cssFile,':root{--accent:#123456}\n');await waitUntil(()=>count()>beforeCss);
        const cssOutput=await snapshot(out),newCss=Object.keys(cssOutput).find(f=>f.startsWith('_lume/custom-')&&f.endsWith('.css'));
        assert.ok(newCss&&newCss!==oldCss&&!cssOutput[oldCss]);assert.ok((await get('docs/')).text.includes(newCss));assert.match((await get(newCss)).text,/#123456/);
        const cssHash=digest(cssOutput),afterCss=count();await writeFile(cssFile,originalCss);await waitUntil(()=>count()>afterCss);assert.deepEqual(await snapshot(out),initial);
        // Configuration changes pause the watcher until restart; external
        // configuration edits must not unexpectedly alter the running build.
        const beforeConfig=count();await writeFile(configFile,config+'\n// changed config\n');
        await waitUntil(()=>stderr.includes('Configuration changed. Restart preview'));
        await writeFile(file,original.replace('# Lume.js documentation','# Lume.js documentation\n\nLumeWatchPaused'));
        await delay(1400);assert.equal(count(),beforeConfig);assert.deepEqual(await snapshot(out),initial);
        await writeFile(file,original);
        const row={label,base,files:Object.keys(initial).length,startupMs,rssInitial,edits,repairMs,invalidRetained:true,changedTargetInvalidated:true,themeChanged:true,themeOutputHash:cssHash,configPaused:true,restoredExact:true,initialHash:digest(initial),initial};cases.push(row);
        console.log(JSON.stringify({...row,initial:undefined}));
    }finally{
        if(child){child.kill('SIGTERM');await new Promise(resolve=>{if(child.exitCode!==null)resolve();else child.once('exit',resolve);});}
        await rm(project,{recursive:true,force:true});
    }
}
await writeFile(output,JSON.stringify(cases.map(({initial,...rest})=>rest),null,2)+'\n');
