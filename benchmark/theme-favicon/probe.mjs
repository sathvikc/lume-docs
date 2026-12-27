import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {createServer,request} from 'node:http';
import {join,resolve} from 'node:path';
import {setTimeout as pause} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';

const [old,current,work,playwright,chrome]=process.argv.slice(2).map(file=>resolve(file));
assert.ok(chrome,'Pass two installed packages, a new work directory, Playwright and Chromium');
const {chromium}=await import(pathToFileURL(playwright));
const {serve}=await import(pathToFileURL(join(current,'src/index.js')));
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAI0lEQVR4nGMQLSn9TwlmGHwGIINRA4aFAdjAEDCAVDzwBgAAjC5W8vHxfE8AAAAASUVORK5CYII=','base64');
const edited=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAJklEQVR4nGNQNIj7TwlmGHwG/L8UAcejBgwLA7DhIWAAqXjgDQAAEi/wgjbGMlAAAAAASUVORK5CYII=','base64');
// Single-entry ICO with the same synthetic 16×16 PNG as its image.
const header=Buffer.from('00000100010010100000010020000000000016000000','hex');
header.writeUInt32LE(png.length,14);
const ico=Buffer.concat([header,png]);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const icon=(base,bytes,suffix)=>base+'_lume/custom-'+sha(bytes)+suffix;
const link=html=>html.match(/<link rel="icon" href="([^"]+)" type="([^"]+)"/)?.slice(1);
const cli=(pkg,root,...args)=>execFileSync(join(pkg,'../.bin/lume-docs'),args,{cwd:root,encoding:'utf8'}).trim();
const configure=(root,config)=>writeFile(join(root,'lume.config.mjs'),'export default '+JSON.stringify(config));
const listen=server=>new Promise(r=>server.listen(0,'127.0.0.1',()=>r('http://127.0.0.1:'+server.address().port)));
const stop=server=>new Promise(r=>{server.close(r);server.closeAllConnections();});
async function until(fn,label){
    const end=Date.now()+12000;
    while(!fn()){
        assert.ok(Date.now()<end,'Timed out: '+label);
        await pause(25);
    }
}

async function cliServer(pkg,root,command,...args){
    const reservation=createServer();
    const port=new URL(await listen(reservation)).port;
    await stop(reservation);
    const child=spawn(join(pkg,'../.bin/lume-docs'),[command,port,...args],{cwd:root,stdio:['ignore','pipe','pipe']});
    let log='';
    for(const stream of [child.stdout,child.stderr])stream.on('data',data=>{log+=data;});
    const exited=new Promise(r=>child.once('exit',r));
    const close=async()=>{child.kill();await exited;};
    try{await until(()=>log.includes('http://127.0.0.1:'+port)||child.exitCode!==null,command);assert.equal(child.exitCode,null,log);}
    catch(e){await close();throw e;}
    return {url:'http://127.0.0.1:'+port,close,log:()=>log};
}

async function getPair(origin,route,status=200){
    const get=await fetch(origin+route),head=await fetch(origin+route,{method:'HEAD'});
    assert.equal(get.status,status,route);
    assert.equal(head.status,status,route);
    assert.equal(head.headers.get('content-type'),get.headers.get('content-type'),route);
    assert.equal(head.headers.get('content-length'),get.headers.get('content-length'),route);
    assert.equal((await head.arrayBuffer()).byteLength,0,route);
    return {body:Buffer.from(await get.arrayBuffer()),type:get.headers.get('content-type')};
}

async function browserRead(browser,origin,route,expected,type,javaScriptEnabled,fallback){
    // Chromium's favicon fetch need not appear in a page-scoped network log.
    // Observe the actual GET before forwarding it unchanged to the local server.
    const hits=[];
    const proxy=createServer((req,res)=>{
        const target=new URL(origin);
        req.pipe(request(target.origin+req.url,{method:req.method,headers:{...req.headers,host:target.host}},upstream=>{
            hits.push({method:req.method,path:req.url,status:upstream.statusCode,type:upstream.headers['content-type']});
            res.writeHead(upstream.statusCode,upstream.headers);upstream.pipe(res);
        }).on('error',()=>{res.writeHead(502).end();}));
    });
    const url=await listen(proxy);
    const ctx=await browser.newContext({javaScriptEnabled,viewport:{width:320,height:800}});
    try{
        const page=await ctx.newPage();
        const errors=[],external=[];
        page.on('pageerror',error=>errors.push(error.message));
        page.on('request',req=>{if(!req.url().startsWith(url+'/'))external.push(req.url());});
        assert.equal((await page.goto(url+route)).status(),200);
        assert.equal(await page.locator('article h1').count(),1);
        assert.equal(await page.locator('script').count(),0);
        const tag=page.locator('head link[rel=icon]');
        const requested=expected??'/favicon.ico';
        if(expected){
            assert.equal(await tag.getAttribute('href'),expected);
            assert.equal(await tag.getAttribute('type'),type);
        }else assert.equal(await tag.count(),0);
        await until(()=>hits.some(hit=>hit.path===requested),'native request for '+requested);
        const observed=hits.find(hit=>hit.path===requested);
        assert.equal(observed.method,'GET');
        assert.equal(observed.status,expected?200:fallback);
        if(expected)assert.ok(!hits.some(hit=>hit.path==='/favicon.ico'));
        assert.deepEqual(errors,[]);
        assert.deepEqual(external,[]);
        return observed;
    }finally{await ctx.close();await stop(proxy);}
}

await mkdir(work);
const browser=await chromium.launch({executablePath:chrome,chromiumSandbox:process.env.LUME_CHROMIUM_NO_SANDBOX!=='1'});
const matrix=[];
try{
    for(const base of ['/','/project/']){
        const dir=join(work,base==='/'?'root':'sub');
        for(const relative of ['docs','stable','v1','plain','branding']){
            await mkdir(join(dir,relative),{recursive:true});
            if(relative!=='branding')await writeFile(join(dir,relative,'index.md'),'# Welcome\n');
        }
        await writeFile(join(dir,'docs','guide.md'),'# Guide\n');
        await writeFile(join(dir,'stable','demo.md'),'# Demo with a reading shell\n');
        await writeFile(join(dir,'docs','favicon.ico'),ico);
        await writeFile(join(dir,'branding','icon.png'),png);
        await writeFile(join(dir,'branding','legacy.ico'),ico);
        await configure(dir,{base});
        cli(old,dir,'build');
        const fallback=await cliServer(old,dir,'preview');
        try{
            assert.deepEqual((await getPair(fallback.url,base+'favicon.ico')).body,ico);
            const native=await browserRead(browser,fallback.url,base+'guide/',null,null,false,base==='/'?200:404);
            matrix.push({base,mode:'0.43.0 preview',native});
        }finally{await fallback.close();}

        const config={base,search:true,redirects:{'/old/':'/docs/'},collections:[
            {source:'stable',entry:'/docs/',label:'Stable',navigation:[{title:'Pages',pages:[
                {file:'index.md'},{file:'demo.md',trustedDemo:{title:'Demo',markup:'<p>Demo</p>',stylesheet:'p{color:green}',script:'void 0;'}}
            ]}]},
            {source:'v1',entry:'/docs/v1/',label:'Version 1'},
            {source:'plain',entry:'/plain/',label:'Plain',versioned:false}
        ]};
        await writeFile(join(dir,'v1','favicon.ico'),ico);
        await configure(dir,config);
        cli(old,dir,'build');
        const prior=await cliServer(old,dir,'preview');
        const fixedRoutes=['docs/_search/','docs/v1/_search/','plain/_search/','404.html','old/','missing/'];
        let fixed;
        try{
            assert.deepEqual((await getPair(prior.url,base+'docs/v1/_assets/favicon.ico')).body,ico);
            const native=await browserRead(browser,prior.url,base+'docs/v1/',null,null,false,404);
            matrix.push({base,mode:'0.43.0 version preview',native});
            fixed=await Promise.all(fixedRoutes.map((route,i)=>getPair(prior.url,base+route,i===5?404:200)));
        }finally{await prior.close();}

        config.theme={favicon:'branding/icon.png'};
        config.collections[1].theme={favicon:'branding/legacy.ico'};
        config.collections[2].theme={favicon:false};
        await configure(dir,config);
        assert.match(cli(current,dir,'check'),/4 pages, 3 assets/);
        assert.match(cli(current,dir,'build'),/4 pages, 3 assets/);
        const pngURL=icon(base,png,'.png'),icoURL=icon(base,ico,'.ico');
        const routes=[['docs/',pngURL,'image/png'],['docs/demo/',pngURL,'image/png'],
            ['docs/v1/',icoURL,'image/vnd.microsoft.icon'],['plain/',null,null]];
        for(const mode of ['preview','serve','prerender']){
            const handle=mode==='prerender'?await serve(config,dir,{port:0,prerender:['/docs/','/docs/v1/']}):await cliServer(current,dir,mode);
            try{
                const origin=new URL(handle.url).origin;
                for(const [route,expected,type] of routes){
                    const {body}=await getPair(origin,base+route);
                    assert.deepEqual(body,await readFile(join(dir,'dist-docs',route,'index.html')));
                    assert.deepEqual(link(body.toString()),expected?[expected,type]:undefined);
                    for(const js of [false,true]){
                        const native=await browserRead(browser,origin,base+route,expected,type,js,404);
                        matrix.push({base,mode,route,js,native});
                    }
                }
                for(const [url,bytes,type] of [[pngURL,png,'image/png'],[icoURL,ico,'image/x-icon']]){
                    const result=await getPair(origin,url);
                    assert.deepEqual(result,{body:bytes,type});
                }
                for(const [i,route] of fixedRoutes.entries()){
                    const status=i===5||(i===3&&mode!=='preview')?404:200;
                    assert.deepEqual(await getPair(origin,base+route,status),fixed[i]);
                }
            }finally{await handle.close();}
        }

        const watch=await cliServer(current,dir,'preview','--watch');
        try{
            const asset=join(dir,'branding','icon.png');
            const page=base+'docs/';
            const replace=async bytes=>{
                const prior=watch.log().split('Preview rebuilt:').length;
                await writeFile(asset,bytes);
                await until(()=>watch.log().split('Preview rebuilt:').length>prior,'watch rebuild');
            };
            const initial=(await getPair(watch.url,page)).body;
            await replace(edited);
            const updated=(await getPair(watch.url,page)).body;
            const updatedURL=icon(base,edited,'.png');
            assert.deepEqual(link(updated.toString()),[updatedURL,'image/png']);
            assert.deepEqual((await getPair(watch.url,updatedURL)).body,edited);
            await getPair(watch.url,pngURL,404);
            await rm(asset);
            await until(()=>watch.log().includes('Preview rebuild failed'),'watch deletion');
            assert.deepEqual((await getPair(watch.url,page)).body,updated);
            assert.deepEqual((await getPair(watch.url,updatedURL)).body,edited);
            await replace(png);
            assert.deepEqual(link((await getPair(watch.url,page)).body.toString()),link(initial.toString()));
            assert.deepEqual((await getPair(watch.url,pngURL)).body,png);
            matrix.push({base,mode:'watch',edit:true,deletionRollback:true,restored:true});
        }finally{await watch.close();}
    }
    console.log(JSON.stringify({chromium:browser.version(),matrix},null,2));
}finally{await browser.close();}
