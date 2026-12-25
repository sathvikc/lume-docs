// Run against actual installed generated output; compare unchanged HTML/links
// while intercepting only the local search script with a controlled variant.
import assert from 'node:assert/strict';
import {readFile,writeFile,stat} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {resolve,join} from 'node:path';
import {createServer} from 'node:net';
import {pathToFileURL} from 'node:url';
import {gzipSync,brotliCompressSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const [root,chrome,playwright,label,resultPath]=process.argv.slice(2,7).map((p,i)=>i===3?p:resolve(p));
const rounds=Number(process.argv[7]??3),throttle=Number(process.argv[8]??1);
const cfg=JSON.parse(await readFile(join(root,'search-configs.json')))[label];
assert(cfg&&rounds>0&&throttle>=1);
const {chromium}=await import(pathToFileURL(playwright));
const base=cfg.base;
const mode=cfg.collections[0].search===true?'title':cfg.collections[0].search;
const asset=mode==='title'?'search.js':mode==='body'?'search-body.js':'search-body-words.js';
const output=join(root,'dist-docs');
const baseline=await readFile(join(output,'_lume',asset),'utf8');
function guard(source){
    const s=source.replace('    let previous=rows;','    let previous=rows;\n    const setHidden=(row,value)=>{if(row.hidden!==value)row.hidden=value;};')
        .replaceAll('row.hidden=!terms.every(term=>text.includes(term));','setHidden(row,!terms.every(term=>text.includes(term)));')
        .replaceAll('row.hidden=false;','setHidden(row,false);')
        .replaceAll('row.hidden=length===Infinity;','setHidden(row,length===Infinity);');
    assert(s!==source&&s.includes('setHidden(row,'));
    return s;
}
function moves(source){
    return guard(source).replace('    let previous=rows;',`    let previous=rows;
    function reorder(ordered){
        let cursor=list.firstElementChild;
        for(const row of ordered){
            if(row===cursor)cursor=cursor.nextElementSibling;
            else list.insertBefore(row,cursor);
        }
    }`).replaceAll('list.append(...ordered);','reorder(ordered);');
}
function priority(source){
    assert(mode==='title');
    return guard(source).replace('    let previous=rows;',`    let previousExact=[];
    function reorderExact(exact){
        if(exact.length===previousExact.length&&exact.every((row,i)=>row===previousExact[i]))return;
        const current=new Set(exact),old=new Set(previousExact);
        let next=null;
        for(let i=rows.length-1;i>=0;i--){
            const row=rows[i];
            if(current.has(row))continue;
            if(old.has(row))list.insertBefore(row,next);
            next=row;
        }
        if(exact.length)list.prepend(...exact);
        previousExact=exact;
    }`)
        .replace('if(query&&!row.hidden&&direct===exactLabel)exact.push(row);else rest.push(row);','if(query&&!row.hidden&&direct===exactLabel)exact.push(row);')
        .replace(/        const ordered=exact.length\?\[\.\.\.exact,\.\.\.rest\]:rows;\n        if\(ordered.some\(\(row,i\)=>row!==previous\[i\]\)\)\{\n            list.append\(\.\.\.ordered\);\n            previous=ordered;\n        \}/,'        reorderExact(exact);');
}
const experiment=process.argv[9]??(mode==='title'?'priority':'moves');
assert(['priority','moves'].includes(experiment)&&!(experiment==='priority'&&mode!=='title'));
const variants={baseline,guard:guard(baseline),...(experiment==='priority'?{priority:priority(baseline)}:{moves:moves(baseline)})};
assert(!variants.priority||variants.priority.includes('reorderExact(exact);')&&!variants.priority.includes('rest.push(row)')&&!variants.priority.includes('list.append(...ordered)'));
const queries=['asyncio','Coroutines and Tasks','pathlib','socket','thread','task cancellation','exception group','context manager','pattern matching','zz-lume-no-match','','a','as','asy','asyn','async','asyncio','ＡＳＹＮＣＩＯ',''];
const cli=join(root,'node_modules/lume-docs/src/cli.js');
const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
const origin='http://127.0.0.1:'+port;
const child=spawn(process.execPath,[cli,'preview',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
let log='';child.stdout.on('data',b=>log+=b);
const results={label,mode,base,rounds,throttle,queries,scopes:{},scriptBytes:Object.fromEntries(Object.entries(variants).map(([name,v])=>[name,Buffer.byteLength(v)]))};
const browser=await chromium.launch({executablePath:chrome,chromiumSandbox:true});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
try{
    const deadline=Date.now()+10000;while(!log.includes('Preview:')){assert(child.exitCode===null&&Date.now()<deadline);await new Promise(r=>setTimeout(r,30))}
    for(const collection of cfg.collections){
        const route=collection.entry.slice(1)+'_search/index.html',markup=await readFile(join(output,route));
        const url=origin+base+collection.entry.slice(1)+'_search/';
        const scope={bytes:markup.length,gzip:gzipSync(markup).length,brotli:brotliCompressSync(markup).length,variants:{}};
        results.scopes[collection.entry]=scope;
        const nojs=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:800}});
        try{
            const p=await nojs.newPage();await p.goto(url);
            const rows=p.locator('#search-results > li');
            scope.rows=await rows.count();
            assert(scope.rows>0&&await rows.first().isVisible());
            assert(await p.locator('#search-controls').isHidden());
            const first=rows.first().locator('a'),href=await first.getAttribute('href');
            assert(href.startsWith(base+collection.entry.slice(1)));
            await first.focus();await p.keyboard.press('Enter');await p.waitForURL(origin+href);
        }finally{await nojs.close();}
        for(let round=0;round<rounds;round++){
            const names=Object.keys(variants),ordered=[...names.slice(round%names.length),...names.slice(0,round%names.length)];
            for(const name of ordered){
                const ctx=await browser.newContext({viewport:{width:320,height:800}});
                try{
                    await ctx.route('**/_lume/'+asset,r=>r.fulfill({contentType:'text/javascript; charset=utf-8',body:variants[name]}));
                    const p=await ctx.newPage();
                    if(throttle!==1){const cdp=await ctx.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:throttle});}
                    const observed=[];p.on('request',r=>observed.push(r.url()));
                    const response=await p.goto(url,{waitUntil:'load'});assert.equal(response.status(),200);
                    const ready=await p.evaluate(()=>{const t=performance.getEntriesByType('navigation')[0];return {domContentLoaded:t.domContentLoadedEventEnd,load:t.loadEventEnd,controls:!document.querySelector('#search-controls').hidden}});
                    assert(ready.controls&&observed.every(u=>u.startsWith(origin+'/')));
                    const receipt=await p.evaluate(async queries=>{
                        const input=document.querySelector('#search-query'),list=document.querySelector('#search-results'),status=document.querySelector('#search-status'),clear=document.querySelector('#search-clear');
                        const observer=new MutationObserver(()=>{});
                        observer.observe(list,{attributes:true,attributeFilter:['hidden'],childList:true,subtree:true});
                        const snap=async()=>{
                            const rows=Array.from(list.children,r=>[r.querySelector('a').getAttribute('href'),r.hidden]);
                            const body=JSON.stringify([rows,status.textContent]);
                            const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(body));
                            return {hash:Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join(''),count:rows.filter(r=>!r[1]).length,first:rows.find(r=>!r[1])?.[0]??null};
                        };
                        const initial=await snap(),steps=[];
                        for(const query of queries){
                            observer.takeRecords();
                            const start=performance.now();
                            if(query==='')clear.click();
                            else {input.value=query;input.dispatchEvent(new Event('input',{bubbles:true}));}
                            const sync=performance.now()-start;
                            // Force layout once per query; report it separately
                            // from the synchronous handler and two-frame latency.
                            const height=list.offsetHeight,layout=performance.now()-start;
                            const records=observer.takeRecords();
                            const attrs=records.filter(r=>r.type==='attributes').length;
                            const moves=records.filter(r=>r.type==='childList'&&r.target===list).reduce((sum,r)=>sum+r.addedNodes.length+r.removedNodes.length,0);
                            await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
                            const frame=performance.now()-start;
                            const result=await snap();
                            if(query===''){if(result.hash!==initial.hash)throw Error('clear differs from initial');if(document.activeElement!==input)throw Error('clear focus');}
                            steps.push({query,sync,layout,frame,attrs,moves,height,...result});
                        }
                        observer.disconnect();return {initial,steps};
                    },queries);
                    for(const step of receipt.steps)if(step.first)assert(step.first.startsWith(base+collection.entry.slice(1)));
                    // All result order, hidden flags and status text must match,
                    // not just top N visible results.
                    const existing=scope.variants.baseline?.[0]?.receipt;
                    if(existing)assert.deepEqual(receipt.steps.map(s=>[s.hash,s.count,s.first]),existing.steps.map(s=>[s.hash,s.count,s.first]));
                    (scope.variants[name]??=[]).push({ready,receipt});
                }finally{await ctx.close()}
            }
        }
        const expected=scope.variants.baseline[0].receipt.steps.map(s=>[s.hash,s.count,s.first]);
        for(const variant of Object.values(scope.variants))for(const run of variant)assert.deepEqual(run.receipt.steps.map(s=>[s.hash,s.count,s.first]),expected);
        const quantile=(arr,p)=>[...arr].sort((a,b)=>a-b)[Math.min(arr.length-1,Math.ceil(p*arr.length)-1)];
        const summary={};
        for(const [name,runs] of Object.entries(scope.variants)){
            const steps=runs.flatMap(r=>r.receipt.steps);
            summary[name]={readyMedian:quantile(runs.map(r=>r.ready.domContentLoaded),.5),
                syncMedian:quantile(steps.map(s=>s.sync),.5),syncP95:quantile(steps.map(s=>s.sync),.95),
                layoutMedian:quantile(steps.map(s=>s.layout),.5),layoutP95:quantile(steps.map(s=>s.layout),.95),
                frameP95:quantile(steps.map(s=>s.frame),.95),attrs:steps.reduce((n,s)=>n+s.attrs,0),moves:steps.reduce((n,s)=>n+s.moves,0)};
        }
        scope.summary=summary;
        console.log(collection.entry,scope.rows,scope.bytes,scope.gzip,JSON.stringify(summary));
        await writeFile(resultPath,JSON.stringify(results,null,2));
    }
}finally{await browser.close();if(child.exitCode===null)await new Promise(r=>{child.once('exit',r);child.kill()});}
