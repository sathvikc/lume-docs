// Real installed preview: only converted Lume pages are opened in Chromium.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const [cli,work,receipt,playwright,chrome]=process.argv.slice(2).map(p=>path.resolve(p));
const data=JSON.parse(await readFile(receipt,'utf8'));
const {chromium}=await import(pathToFileURL(playwright));
const hash=b=>createHash('sha256').update(b).digest('hex');
async function preview(root,base){
    const socket=createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
    const child=spawn(process.execPath,[cli,'preview',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
    await new Promise((r,j)=>{const t=setTimeout(()=>j(Error('Preview timeout')),10000);child.stdout.once('data',()=>{clearTimeout(t);r();});child.once('exit',()=>{clearTimeout(t);j(Error('Preview exited'));});});
    return {url:'http://127.0.0.1:'+port+base,close:()=>child.kill()};
}
const browser=await chromium.launch({executablePath:chrome,headless:true,chromiumSandbox:true});
const rows=[];
try{
    for(const mount of data.mounts){
        const root=path.join(work,mount.base==='/'?'root':'sub'),s=await preview(root,mount.base);
        try{
            for(const javaScriptEnabled of [false,true])for(const width of [320,1280]){
                const ctx=await browser.newContext({javaScriptEnabled,viewport:{width,height:900}});
                const outside=[],errors=[];
                await ctx.route('**/*',route=>{
                    if(new URL(route.request().url()).origin===new URL(s.url).origin)return route.continue();
                    outside.push(route.request().url());return route.abort();
                });
                const p=await ctx.newPage();p.on('pageerror',e=>errors.push(String(e)));
                let pages=0,bookmarks=0,links=0,images=0,imageLinks=0,assets=0;
                for(const record of mount.pages){
                    const url=s.url+record.route.slice(1);
                    const response=await p.goto(url,{waitUntil:'load'});assert.equal(response.status(),200);
                    assert.equal(await p.locator('article pre code').count(),record.codeCount);
                    assert.equal(await p.locator('article script,article iframe,article object,article embed,article dl').count(),0);
                    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
                    if(record.page==='architecture'){
                        const image=p.locator('article img');assert.equal(await image.count(),1);
                        assert.ok(await image.evaluate(e=>e.complete&&e.naturalWidth===884&&e.naturalHeight===458));
                        assert.match(await image.getAttribute('alt'),/CamelContext contains routes/);images++;
                    }
                    if(record.notes.length)assert.equal(await p.locator('article blockquote').count(),record.notes.length);
                    if(record.tableRows.length)assert.equal(await p.locator('article table tr').count(),9);
                    if(!javaScriptEnabled)await p.screenshot({path:path.join(root,record.page+'-'+width+'.png'),fullPage:true});
                    pages++;
                    const file=record.page==='architecture'?'index.md':record.page+'.md';
                    for(const [,old,text] of record.headings){
                        await p.goto(url+'#'+old);
                        const target=await p.evaluate(()=>{const t=document.querySelector(':target');return {id:t?.id,heading:t?.parentElement?.id,text:t?.parentElement?.textContent.trim()};});
                        assert.deepEqual(target,{id:old,heading:mount.aliases[file][old],text});bookmarks++;
                    }
                }
                await p.goto(s.url);const full=p.getByRole('link',{name:'Open full-size diagram'});await full.focus();await p.keyboard.press('Enter');await p.waitForURL(s.url+'images/camel-architecture.png');imageLinks++;
                const source=s.url+'bean-integration/',target=s.url+'bean-injection/';
                for(let n=0;n<3;n++){
                    await p.goto(source);const all=p.locator('article a[href="'+mount.base+'bean-injection/"]');
                    assert.equal(await all.count(),3);await all.nth(n).focus();await p.keyboard.press('Enter');await p.waitForURL(target);links++;
                }
                for(const file of ['images/camel-architecture.png','LICENSE.txt','NOTICE.txt']){
                    const r=await fetch(s.url+file);assert.equal(r.status,200);
                    assert.match(r.headers.get('content-type'),file.endsWith('.png')?/image\/png/:/text\/plain/);
                    assert.equal(hash(Buffer.from(await r.arrayBuffer())),hash(await readFile(path.join(root,'docs',file))));
                    const h=await fetch(s.url+file,{method:'HEAD'});assert.equal(h.status,200);assert.equal(await h.text(),'');assets++;
                }
                assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
                rows.push({base:mount.base,width,javaScriptEnabled,pages,bookmarks,links,images,imageLinks,assets});await ctx.close();
            }
        }finally{s.close();}
    }
}finally{await browser.close();}
console.log(JSON.stringify(rows,null,2));
