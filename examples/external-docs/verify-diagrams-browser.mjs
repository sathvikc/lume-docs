// Run after verify-diagrams.py in the same installed disposable consumer.
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {readFile,writeFile,unlink,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'node:net';
import {createHash} from 'node:crypto';
const [root,chrome,playwright]=process.argv.slice(2).map(p=>resolve(p));
const {chromium}=await import(pathToFileURL(playwright));
const spec=JSON.parse(await readFile(join(root,'diagram-spec.json'),'utf8'));
const browser=await chromium.launch({executablePath:chrome,chromiumSandbox:true});
const cli=join(root,'node_modules/lume-docs/src/cli.js');
const config=join(root,'lume.config.mjs'),output=join(root,'dist-docs'),artifacts=join(root,'diagram-browser');
await mkdir(artifacts,{recursive:true});
const hash=data=>createHash('sha256').update(data).digest('hex');
const read=path=>readFile(join(output,path));
let contexts=0,pages=0,pdfs=0,requests=0,fullSize=0,blocked=0,printFixes=0;
const screenHashes=new Map();
const scales=[];
try{
    for(const cfg of spec.configs){
        const base=cfg.base,label=base==='/'?'root':'project';
        await writeFile(config,'export default '+JSON.stringify(cfg),{flag:'wx'});
        execFileSync(process.execPath,[cli,'build'],{cwd:root,encoding:'utf8'});
        const receipt=JSON.parse(await readFile(join(root,label+'-receipt.json'),'utf8'));
        for(const [path,expected] of Object.entries(receipt))assert.equal(hash(await read(path)),expected);
        const reserve=createServer();await new Promise(r=>reserve.listen(0,'127.0.0.1',r));const port=reserve.address().port;await new Promise(r=>reserve.close(r));
        const child=spawn(process.execPath,[cli,'preview',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
        let log='';child.stdout.on('data',b=>log+=b);
        try{
            const deadline=Date.now()+10000;while(!log.includes('Preview:')){assert(child.exitCode===null&&Date.now()<deadline);await new Promise(r=>setTimeout(r,30))}
            const origin='http://127.0.0.1:'+port;
            for(const locale of ['en','rtl']){
                const files=[locale+'/index.html',locale+'/_assets/shaka-license.txt',locale+'/_assets/openshift-license.txt',locale+'/_assets/openshift-notice.txt',
                    ...Object.keys(spec.results).flatMap(name=>[locale+'/'+name+'/index.html',locale+'/'+name+'-baseline/index.html',locale+'/_assets/images/'+name+'.png'])];
                for(const file of files){
                    const url=origin+base+file.replace(/index\.html$/,'');
                    const got=await fetch(url),head=await fetch(url,{method:'HEAD'});
                    assert.equal(got.status,200);assert.equal(head.status,200);
                    assert.equal(got.headers.get('content-type'),head.headers.get('content-type'));
                    if(file.endsWith('.png'))assert.match(got.headers.get('content-type'),/^image\/png/);
                    assert.equal(hash(Buffer.from(await got.arrayBuffer())),receipt[file]);
                    assert.equal((await head.arrayBuffer()).byteLength,0);requests++;
                }
                for(const width of [320,1280])for(const colorScheme of ['light','dark']){
                    const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width,height:900},colorScheme});
                    try{
                        const p=await ctx.newPage();
                        for(const [name,result] of Object.entries(spec.results)){
                            const seen=[];const record=r=>seen.push(r.url());p.on('request',record);
                            const uri=origin+base+locale+'/'+name+'/';
                            await p.goto(uri);const img=p.locator('article img');
                            assert.equal(await img.count(),1);
                            assert.equal(await p.locator('article pre code').count(),1);
                            assert.equal(await p.locator('article script,article svg').count(),0);
                            const dimensions=await img.evaluate(img=>({actual:[img.naturalWidth,img.naturalHeight],width:img.getBoundingClientRect().width,alt:img.alt,loaded:img.complete}));
                            assert.deepEqual(dimensions.actual,result.size);
                            assert(dimensions.width<=width&&dimensions.alt&&dimensions.loaded);
                            assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
                            assert(seen.every(url=>url.startsWith(origin+'/')));
                            const href=base+locale+'/_assets/images/'+name+'.png';
                            const link=p.getByRole('link',{name:'Open full-size diagram'});
                            assert.equal(await link.getAttribute('href'),href);
                            if(width===320&&colorScheme==='light'){
                                scales.push({base,locale,name,displayWidth:dimensions.width,naturalWidth:dimensions.actual[0]});
                                await link.focus();await p.keyboard.press('Enter');
                                await p.waitForURL(origin+href);
                                const native=await p.locator('img').evaluate(img=>[img.naturalWidth,img.naturalHeight]);
                                assert.deepEqual(native,result.size);fullSize++;
                            }
                            if(width===1280&&colorScheme==='dark'&&name==='architecture'){
                                screenHashes.set(label+'-'+locale,hash(await p.screenshot({animations:'disabled'})));
                                const dest=join(artifacts,label+'-'+locale+'.pdf');
                                await p.pdf({path:dest,format:'A4',printBackground:true});
                                const text=execFileSync('pdftotext',[dest,'-'],{encoding:'utf8'});
                                assert(text.includes('Shaka Packager architecture')&&text.includes('Demuxer')&&text.includes('Representation'));
                                const images=execFileSync('pdfimages',['-list',dest],{encoding:'utf8'});
                                const occurrences=images.split('\n').filter(l=>/^\s*\d+\s+\d+\s+image\s/.test(l));
                                assert(occurrences.length===2); // observed tall-image split in the pinned Chrome default
                                pdfs++;
                            }
                            p.off('request',record);pages++;
                        }
                        contexts++;
                    }finally{await ctx.close()}
                }
                const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:800}});
                try{
                    await ctx.route('**/*.png',r=>r.abort());
                    const p=await ctx.newPage();
                    for(const name of Object.keys(spec.results)){
                        await p.goto(origin+base+locale+'/'+name+'/');
                        assert(await p.locator('article img').evaluate(img=>img.naturalWidth===0&&img.alt));
                        assert.equal(await p.locator('article pre code').count(),1);
                        assert((await p.locator('article pre code').textContent()).startsWith('digraph'));
                        assert.equal(await p.getByRole('link',{name:'Open full-size diagram'}).count(),1);
                        blocked++;
                    }
                }finally{await ctx.close()}
            }
            // Optional author CSS targets just the dedicated image directory.
            // The ordinary on-screen layout must remain unchanged.
            const css=join(root,'diagram-print.css');
            await writeFile(css,'@media print { article img[src*="/images/"] { max-height: 200mm; width: auto; height: auto; break-inside: avoid-page; } }',{flag:'wx'});
            await writeFile(config,'export default '+JSON.stringify({...cfg,theme:{css:'diagram-print.css'}}));
            execFileSync(process.execPath,[cli,'build'],{cwd:root,encoding:'utf8'});
            try{
                for(const locale of ['en','rtl']){
                    const ctx=await browser.newContext({javaScriptEnabled:false,viewport:{width:1280,height:900},colorScheme:'dark'});
                    try{
                        const p=await ctx.newPage();await p.goto(origin+base+locale+'/architecture/');
                        assert.equal(hash(await p.screenshot({animations:'disabled'})),screenHashes.get(label+'-'+locale));
                        const dest=join(artifacts,label+'-'+locale+'-fit.pdf');
                        await p.pdf({path:dest,format:'A4',printBackground:true});
                        const text=execFileSync('pdftotext',[dest,'-'],{encoding:'utf8'});
                        assert(text.split('\f')[0].includes('Shaka Packager architecture'));
                        assert(text.includes('Demuxer')&&text.includes('Representation'));
                        const images=execFileSync('pdfimages',['-list',dest],{encoding:'utf8'});
                        const occurrences=images.split('\n').filter(l=>/^\s*\d+\s+\d+\s+image\s/.test(l));
                        assert.equal(occurrences.length,1);
                        assert.match(occurrences[0],/^\s*1\s/);
                        printFixes++;
                    }finally{await ctx.close()}
                }
            }finally{
                await unlink(css);
                await writeFile(config,'export default '+JSON.stringify(cfg));
                execFileSync(process.execPath,[cli,'build'],{cwd:root,encoding:'utf8'});
            }
        }finally{
            if(child.exitCode===null)await new Promise(r=>{child.once('exit',r);child.kill()});
            await unlink(config);
        }
    }
}finally{await browser.close()}
console.log(JSON.stringify({contexts,pages,pdfs,printFixes,getHeadPairs:requests,fullSize,blocked,scales},null,2));
