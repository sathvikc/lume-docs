// Render only verified licensed excerpts; the raw HTML path below is an
// isolated reference test, never used by Lume Docs or arbitrary input.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,readFile,writeFile,readdir,rm} from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';

const [baseline,candidate,results]=process.argv.slice(2).map(x=>path.resolve(x));
assert.ok(baseline&&candidate&&results&&process.env.PLAYWRIGHT_CORE&&process.env.CHROMIUM);
const pins=JSON.parse(await readFile(new URL('sources.json',import.meta.url),'utf8'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
async function pinned(s,license=false){
    const file=license?s.licenseFile:s.file;
    const bytes=process.env.LUME_INLINE_SOURCE?await readFile(path.join(process.env.LUME_INLINE_SOURCE,s.id+(license?'.LICENSE':'.md'))):
        execFileSync('curl',['-fsSL','--max-time','60',`https://raw.githubusercontent.com/${s.repo}/${s.commit}/${file}`],{maxBuffer:2*1024*1024});
    assert.equal(sha(bytes),license?s.licenseSHA256:s.sourceSHA256,s.id+' '+file);return bytes.toString('utf8');
}
const inputs=[];
for(const s of pins){
    const text=(await pinned(s)).split('\n');await pinned(s,true);
    const excerpt=s.ranges.map(([a,b])=>text.slice(a-1,b).join('\n')).join('\n\n');
    const md='# '+s.id+'\n\n'+excerpt+'\n\n'+
        `[Source](https://github.com/${s.repo}/blob/${s.commit}/${s.file}) · [${s.license}](https://github.com/${s.repo}/blob/${s.commit}/${s.licenseFile})\n`;
    const native=String(await unified().use(remarkParse).use(remarkGfm).use(remarkRehype,{allowDangerousHtml:true}).use(rehypeStringify,{allowDangerousHtml:true}).process(md));
    inputs.push({id:s.id,md,native});
}
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
const rows=[],parity=[];
async function snapshot(dir,relative=''){
    const result={};for(const file of await readdir(path.join(dir,relative),{withFileTypes:true})){
        const key=path.join(relative,file.name);if(file.isDirectory())Object.assign(result,await snapshot(dir,key));else result[key]=sha(await readFile(path.join(dir,key)));
    }return result;
}
async function serve(dir,base,fn){
    const s=createServer(async(req,res)=>{try{
        const pathname=new URL(req.url,'http://localhost').pathname;if(!pathname.startsWith(base))throw Error('mount');
        const route=pathname.slice(base.length),file=path.join(dir,route.endsWith('/')||!route?route+'index.html':route);
        res.setHeader('content-type',file.endsWith('.css')?'text/css':file.endsWith('.js')?'text/javascript':'text/html');
        res.end(await readFile(file));
    }catch{res.statusCode=404;res.end();}});
    await new Promise(r=>s.listen(0,'127.0.0.1',r));
    try{return await fn('http://127.0.0.1:'+s.address().port+base);}finally{await new Promise(r=>s.close(r));}
}
const selector='article kbd,article sub,article sup';
async function observe(context,p){
    const tags=await p.locator(selector).evaluateAll(nodes=>nodes.map(e=>({tag:e.tagName.toLowerCase(),text:e.textContent,attrs:e.attributes.length,verticalAlign:getComputedStyle(e).verticalAlign,font:getComputedStyle(e).fontFamily})));
    const client=await context.newCDPSession(p);
    try{
        const {root}=await client.send('DOM.getDocument');
        const {nodeIds}=await client.send('DOM.querySelectorAll',{nodeId:root.nodeId,selector});
        assert.equal(nodeIds.length,tags.length);
        for(let i=0;i<nodeIds.length;i++){
            const {nodes}=await client.send('Accessibility.getPartialAXTree',{nodeId:nodeIds[i],fetchRelatives:false});
            tags[i].axRole=nodes[0]?.role?.value??null;tags[i].axIgnored=nodes[0]?.ignored??null;
        }
    }finally{await client.detach();}
    return tags;
}
const run=(cli,dir,cmd)=>{
    const r=spawnSync(process.execPath,[cli,cmd],{cwd:dir,encoding:'utf8',timeout:30000});
    assert.equal(r.status,0,r.stderr);
};
try{
    const nativeContext=await browser.newContext({javaScriptEnabled:false});
    try{
        for(const input of inputs){
            const page=await nativeContext.newPage();await page.route('**/*',r=>r.abort());
            await page.setContent('<article>'+input.native+'</article>');
            for(const detail of await page.locator('article details summary').all())await detail.click();
            input.reference=await observe(nativeContext,page);
            assert.ok(input.reference.length>0);
            await page.close();
        }
    }finally{await nativeContext.close();}
    for(const base of ['/','/project/']){
        const project=await mkdtemp(path.join(os.tmpdir(),'lume-inline-proof-'));
        try{
            await mkdir(path.join(project,'docs'));
            await writeFile(path.join(project,'docs/index.md'),'# Inline semantics\n');
            for(const input of inputs)await writeFile(path.join(project,'docs',input.id+'.md'),input.md);
            await writeFile(path.join(project,'docs/control.md'),'# Control\n\nAttributed <kbd onclick="window.pwned=1" id="bad">X</kbd>.\n\nMalformed <sup>X<sub>Y</sup></sub>.\n\nUnsupported <kbd><img src="https://evil.invalid/x" onerror="window.pwned=2">X</kbd>.\n\n<script>window.pwned=3</script>\n\n<iframe src="https://evil.invalid"></iframe>\n\nLiteral `<kbd>X</kbd>` and valid <kbd>**Enter**</kbd>.\n');
            const out=path.join(project,'dist-docs');let baseHashes;
            for(const [mode,cli,inlineSemantics] of [['baseline',baseline,undefined],['default',candidate,undefined],['enabled',candidate,true]]){
                await writeFile(path.join(project,'lume.config.mjs'),'export default '+JSON.stringify({base,search:'body',inlineSemantics}));
                run(cli,project,'check');run(cli,project,'build');
                const hashes=await snapshot(out);
                if(!baseHashes)baseHashes=hashes;
                else if(mode==='default')assert.deepEqual(hashes,baseHashes);
                else{
                    const changed=Object.keys(hashes).filter(k=>hashes[k]!==baseHashes[k]).sort();
                    assert.deepEqual(changed,['control','github','primecount','thermopack','vscode'].map(k=>k+'/index.html'));
                    assert.deepEqual(Object.keys(hashes).sort(),Object.keys(baseHashes).sort());
                    parity.push({base,files:Object.keys(hashes).length,defaultIdentical:true,changed});
                }
                const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:800},colorScheme:'dark'});
                try{
                    await serve(out,base,async origin=>{
                        for(const input of inputs){
                            const page=await context.newPage(),external=[];
                            await page.route('**/*',r=>{if(!r.request().url().startsWith(origin)){external.push(r.request().url());return r.abort();}return r.continue();});
                            await page.goto(origin+input.id+'/');
                            const details=page.locator('article details');
                            if(await details.count())await details.locator('summary').click();
                            const tags=await observe(context,page);
                            if(mode==='enabled'){
                                // Compare actual native semantics, not merely
                                // generated tag spelling. kbd can have a
                                // generic/ignored accessibility node.
                                const simplified=all=>all.map(({tag,text,attrs,verticalAlign,axRole,axIgnored})=>({tag,text,attrs,verticalAlign,axRole,axIgnored}));
                                assert.deepEqual(simplified(tags),simplified(input.reference),input.id);
                                for(const tag of tags){if(tag.tag==='kbd')assert.match(tag.font,/monospace/i);else assert.equal(tag.verticalAlign,tag.tag==='sup'?'super':'sub');}
                            }else assert.equal(tags.length,0);
                            assert.equal(external.length,0);
                            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));
                            rows.push({base,mode,id:input.id,tags});
                            await page.close();
                        }
                        // An actual JS-enabled browser must not execute the
                        // deliberately unsafe source, or request external assets.
                        const controlContext=await browser.newContext();try{
                            const control=await controlContext.newPage(),external=[];
                            await control.route('**/*',r=>{if(!r.request().url().startsWith(origin)){external.push(r.request().url());return r.abort();}return r.continue();});
                            await control.goto(origin+'control/');
                            assert.equal(await control.locator('article script,article iframe,article img,[onclick],[onerror],#bad').count(),0);
                            assert.equal(await control.evaluate(()=>window.pwned),undefined);
                            assert.equal(await control.locator(selector).count(),mode==='enabled'?1:0);
                            assert.equal(external.length,0);
                        }finally{await controlContext.close();}
                    });
                }finally{await context.close();}
            }
        }finally{await rm(project,{recursive:true,force:true});}
    }
    const redact=tags=>tags.map(({text,...rest})=>({...rest,textSHA256:sha(text)}));
    await writeFile(results,JSON.stringify({browser:browser.version(),reference:inputs.map(({id,reference})=>({id,tags:redact(reference)})),parity,rows:rows.map(({tags,...rest})=>({...rest,tags:redact(tags)}))},null,2)+'\n');
    console.log(JSON.stringify({browser:browser.version(),parity,counts:rows.map(r=>({base:r.base,mode:r.mode,id:r.id,count:r.tags.length}))}));
}finally{await browser.close();}
