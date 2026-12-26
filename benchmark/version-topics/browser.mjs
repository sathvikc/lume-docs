// Actual keyboard navigation through the installed static version picker.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const [out,base,mode,result]=process.argv.slice(2);
assert.ok(out&&base&&mode&&result&&process.env.PLAYWRIGHT_CORE&&process.env.CHROMIUM);
const groups=JSON.parse(await readFile(new URL('groups.json',import.meta.url),'utf8'));
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const server=createServer(async(req,res)=>{
    try{
        const pathname=new URL(req.url,'http://localhost').pathname;
        if(!pathname.startsWith(base))throw Error('mount');
        const route=pathname.slice(base.length),file=path.join(out,route.endsWith('/')||!route?route+'index.html':route);
        res.setHeader('Content-Type',file.endsWith('.css')?'text/css':'text/html');
        res.end(await readFile(file));
    }catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port+base.slice(0,-1);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:760}});
const rows=[],menus=[];
try{
    const cases=[
        [groups[0][6],'2.3.1',groups[0][5],'/docs/2.3/','isReactive(value)'],
        [groups[0][5],'2.2.1',groups[0][6],'/docs/2.2/','isReactive(value)'],
        [groups[1][6],'2.3.1',groups[1][5],'/docs/2.3/','withPlugins API'],
        [groups[1][5],'2.2.1',groups[1][6],'/docs/2.2/','withPlugins API'],
        [groups[1][5],'1.0.0',null,'/docs/1.0/',null]
    ];
    for(const [source,label,equivalent,fallback,title] of cases){
        const page=await context.newPage(),external=[];
        await page.route('**/*',r=>{if(!r.request().url().startsWith(origin+'/')){external.push(r.request().url());return r.abort();}return r.continue();});
        await page.goto(origin+source);
        const summary=page.locator('.versions summary');await summary.focus();await page.keyboard.press('Enter');
        assert.equal(await summary.evaluate(e=>e.parentElement.open),true);
        const links=page.locator('.versions li a'),count=await links.count();assert.equal(count,10);
        let text,href;
        for(let i=0;i<count;i++){
            await page.keyboard.press('Tab');
            const active=page.locator(':focus');const value=await active.textContent();
            if(value.startsWith(label)){
                text=value;href=await active.getAttribute('href');break;
            }
        }
        const target=mode==='enabled'&&equivalent?equivalent:fallback;
        assert.equal(href,base.slice(0,-1)+target);
        assert.equal(text.includes('(introduction)'),!(mode==='enabled'&&equivalent));
        await Promise.all([page.waitForURL(origin+target),page.keyboard.press('Enter')]);
        const heading=await page.locator('article h1').innerText();
        if(mode==='enabled'&&title)assert.equal(heading,title);
        assert.equal(await page.locator('meta[name=robots]').getAttribute('content'),'noindex');
        assert.equal(external.length,0);
        rows.push({source,label,href,heading,target,keyboard:true,noindex:true,externalRequests:external.length});
        await page.close();
    }
    if(mode==='enabled'){
        const entries=['/docs/next/','/docs/','/docs/2.6/','/docs/2.5/','/docs/2.4/','/docs/2.3/','/docs/2.2/','/docs/2.1/','/docs/2.0/','/docs/1.0/'];
        for(const group of groups)for(const source of group){
            const page=await context.newPage();await page.goto(origin+source);
            await page.locator('.versions summary').click();
            const links=await page.locator('.versions li a').evaluateAll(a=>a.map(e=>({href:e.getAttribute('href'),label:e.textContent,current:e.getAttribute('aria-current')})));
            assert.equal(links.length,10);
            for(let i=0;i<10;i++){
                assert.equal(links[i].href,base.slice(0,-1)+(group[i]??entries[i]));
                assert.equal(links[i].label.includes('(introduction)'),group[i]===undefined);
                assert.equal(links[i].current==='page',group[i]===source);
            }
            menus.push({source,links:links.length,missing:group.length===10?0:1});
            await page.close();
        }
    }
    await writeFile(result,JSON.stringify({browser:browser.version(),mode,base,rows,menus},null,2)+'\n');
    console.log(JSON.stringify({base,mode,rows,menus}));
}finally{await context.close();await browser.close();server.close();}
