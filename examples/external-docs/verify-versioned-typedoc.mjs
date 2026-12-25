// Actual two-version TypeDoc adoption and pre-registered search tasks.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {spawn,spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdtemp,mkdir,readFile,writeFile,copyFile,cp,readdir,rm} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const [toolsArg,oldArg,newArg,cliArg]=process.argv.slice(2);
assert.ok(toolsArg&&oldArg&&newArg&&cliArg,'Pass tools project, two installed SSR package directories, and installed Docs CLI');
const tools=path.resolve(toolsArg),cli=path.resolve(cliArg),require=createRequire(path.join(tools,'package.json')),ts=require('typescript');
const typedoc=path.join(tools,'node_modules/typedoc/bin/typedoc');
const json=async p=>JSON.parse(await readFile(p,'utf8'));
for(const [name,version] of Object.entries({'typedoc':'0.28.20','typedoc-plugin-markdown':'4.14.1','typescript':'5.9.3'}))assert.equal((await json(path.join(tools,'node_modules',name,'package.json'))).version,version);
const tasks=await json(new URL('./ssr-api-search-tasks.json',import.meta.url));
const taskHash=createHash('sha256').update(await readFile(new URL('./ssr-api-search-tasks.json',import.meta.url))).digest('hex');
assert.equal(tasks.length,22);assert.equal(taskHash,'e0afaa3057d6a395a82f370f9240a1f05bd36e4791a2699a179955cc63515a38');
const common={'types/call-args.d.ts':'62651bbb24123912a66d73cb7ac490df986a17fe','types/jsx-dev-runtime.d.ts':'e0a17cdeea80b9a6a2092f1791ad11625d8c98e4','types/jsx-runtime.d.ts':'d9b60ebcc9e40d47e9480c39e74765169f0c0c53','types/jsx.d.ts':'07e695cb68c6fe69bbef4fef66edd9561af5cea6','types/utils.d.ts':'d7c63b0f23c76f16eec104f3b08ef59a93137c71','LICENSE':'f8e51e5afd2bddaefaf7a6101eacff9d4a20ac98'};
const specs=[
    {version:'0.4.0',key:'current',entry:'/api/',dir:path.resolve(newArg),hashes:{...common,'types/index.d.ts':'326c67ad86e4bfe6bb5f56034b666794befa62ac','types/render.d.ts':'e8df0bd3ef737e6f821d4f64e2c10093ec8f5b9e'}},
    {version:'0.3.8',key:'previous',entry:'/v038/',dir:path.resolve(oldArg),hashes:{...common,'types/index.d.ts':'987c72fbf4c4267026cccb5092fe5b6579659726','types/render.d.ts':'47d1bc198238b86527fc6b4f04d28cc77bd1a928'}}
];
for(const spec of specs){
    spec.package=await json(path.join(spec.dir,'package.json'));assert.equal(spec.package.version,spec.version);
    for(const [file,sha] of Object.entries(spec.hashes)){
        const bytes=await readFile(path.join(spec.dir,file));assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),sha,spec.version+' '+file);
    }
}
assert.ok(process.env.LUME_PLAYWRIGHT&&process.env.LUME_CHROMIUM,'Set verified Playwright/Chromium executable paths');
const {chromium}=await import(pathToFileURL(process.env.LUME_PLAYWRIGHT));
const browser=await chromium.launch({executablePath:process.env.LUME_CHROMIUM,headless:true});
const root=await mkdtemp(path.join(tools,'lume-version-api-')),output=path.join(root,'dist-docs'),content=path.join(root,'content');
const run=(bin,args)=>{
    const r=spawnSync(process.execPath,[bin,...args],{cwd:root,encoding:'utf8',timeout:60000});
    assert.ifError(r.error);assert.equal(r.status,0,r.stdout+'\n'+r.stderr);return r.stdout+'\n'+r.stderr;
};
async function readFiles(dir,relative=''){
    const result={};for(const e of await readdir(dir,{withFileTypes:true})){const name=relative+e.name,p=path.join(dir,e.name);if(e.isDirectory())Object.assign(result,await readFiles(p,name+'/'));else result[name]=await readFile(p);}return result;
}
const hashes=files=>Object.fromEntries(Object.entries(files).map(([p,b])=>[p,createHash('sha256').update(b).digest('hex')]));
const sorted=a=>[...new Set(a)].sort();
async function generate(spec,stage){
    const input='input/'+spec.key,file=spec.key+'.typedoc.json',entries=Object.values(spec.package.exports).map(e=>input+'/'+e.types.replace(/^\.\//,''));
    const options={name:'Lume SSR '+spec.version,entryPoints:entries,tsconfig:'tsconfig.json',plugin:['typedoc-plugin-markdown'],out:'content/'+spec.key,json:spec.key+'-model.json',readme:'none',entryFileName:'index',hidePageHeader:true,hideBreadcrumbs:true,disableSources:true,cleanOutputDir:true,...(stage==='concise'?{pageTitleTemplates:{member:'{name}'}}:{})};
    await writeFile(path.join(root,file),JSON.stringify(options));
    const log=run(typedoc,['--options',file]),warnings=log.split('\n').filter(l=>l.includes('[warning]')&&!l.includes('Found '));
    await copyFile(path.join(spec.dir,'LICENSE'),path.join(content,spec.key,'LICENSE.txt'));
    assert.equal(warnings.length,spec.version==='0.4.0'?14:17);
    const model=await json(path.join(root,spec.key+'-model.json'));
    const paths=entries.map(p=>path.join(root,p)),program=ts.createProgram(paths,{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.NodeNext,moduleResolution:ts.ModuleResolutionKind.NodeNext,strict:true,types:[]});
    assert.equal(ts.getPreEmitDiagnostics(program).length,0);
    const checker=program.getTypeChecker(),ids=new Map();function collect(n){ids.set(n.id,n);for(const c of n.children??[])collect(c);}collect(model);
    let exports=0,reexports=0,functions=0,signatures=0;
    for(const p of paths){
        const symbol=checker.getSymbolAtLocation(program.getSourceFile(p)),actual=checker.getExportsOfModule(symbol),module=model.children.find(c=>c.name===path.basename(p,'.d.ts'));
        assert.deepEqual(sorted(actual.map(s=>s.getName())),sorted(module.children.map(c=>c.name)));exports+=actual.length;
        for(const sym of actual){
            const refs=module.children.filter(c=>c.name===sym.getName()),alias=refs.find(c=>c.kind===4194304);
            if(alias){assert.ok(ids.has(alias.target));reexports++;}
            const fn=refs.find(c=>c.kind===64)??(alias?ids.get(alias.target):undefined);if(fn?.kind!==64)continue;
            const v=sym.flags&ts.SymbolFlags.Alias?checker.getAliasedSymbol(sym):sym,n=checker.getSignaturesOfType(checker.getTypeOfSymbolAtLocation(v,v.valueDeclaration??v.declarations[0]),ts.SignatureKind.Call).length;
            assert.equal(n,fn.signatures.length);functions++;signatures+=n;
            if(!alias&&n>1){
                const md=await readFile(path.join(content,spec.key,path.basename(p,'.d.ts'),'functions',sym.getName()+'.md'),'utf8');
                assert.equal((md.match(/^## Call Signature$/gm)??[]).length,n);
            }
        }
    }
    const files=await readFiles(path.join(content,spec.key));
    console.log(JSON.stringify({stage,version:spec.version,pages:Object.keys(files).filter(k=>k.endsWith('.md')).length,exports,reexports,functionExports:functions,signatures,warnings:warnings.length,warningNames:warnings.map(x=>x.replace(/^.*?\[warning\]\s*/, '').split(', defined')[0])}));
    return files;
}
async function build(base){
    const config={title:'Lume SSR',base,entry:specs[0].entry,headingIds:'github',search:'body',collections:specs.map(s=>({source:'content/'+s.key,entry:s.entry,label:s.version,navigation:[{title:'API reference',directory:'.'}]}))};
    await writeFile(path.join(root,'lume.config.mjs'),'export default '+JSON.stringify(config)+';\n');
    assert.match(run(cli,['check']),/check:/);assert.match(run(cli,['build']),/build:/);
}
async function graph(base){
    const files=await readFiles(output),pages=new Map();
    for(const [p,bytes] of Object.entries(files))if(p.endsWith('.html')){
        const html=bytes.toString(),ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length,p);pages.set(p,{html,ids:new Set(ids)});
    }
    let links=0,fragments=0;
    for(const [p,{html}] of pages){
        const route=p.endsWith('index.html')?p.slice(0,-10):p;
        for(const [,href] of html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)){
            const u=new URL(href,'http://127.0.0.1'+base+route);if(u.origin!=='http://127.0.0.1')continue;
            assert.ok(u.pathname.startsWith(base),href);
            const local=decodeURIComponent(u.pathname.slice(base.length)),target=local.endsWith('/')||!local?local+'index.html':local;
            assert.ok(Object.hasOwn(files,target),p+' -> '+href);links++;
            if(u.hash){assert.ok(pages.get(target)?.ids.has(decodeURIComponent(u.hash.slice(1))),p+' -> '+href);fragments++;}
        }
    }
    const manifest=await json(path.join(output,'manifest.json')),routes=new Set(manifest.map(p=>p.route)),titleIds={};
    let equivalentVersionLinks=0,introductionFallbacks=0;
    for(const {route,collection} of manifest){
        const html=pages.get(route.slice(1)+'index.html').html;assert.doesNotMatch(html,/<script\b/);
        const anchor=html.match(/<div\b[^>]*class="page-anchor"[^>]*>/)?.[0];assert.ok(anchor,route);
        titleIds[route]=anchor.match(/\sid="([^"]+)"/)?.[1];assert.ok(titleIds[route],route);
        const own=specs.find(s=>s.version===collection),other=specs.find(s=>s!==own),equivalent=other.entry+route.slice(own.entry.length),exists=routes.has(equivalent);
        const target=exists?equivalent:other.entry,menu=html.match(/<nav [^>]*class="versions"[^>]*>.*?<\/nav>/s)?.[0];
        assert.ok(menu,route);assert.ok(menu.includes('href="'+base.slice(0,-1)+target+'"'),route);
        assert.ok(menu.includes('href="'+base.slice(0,-1)+route+'" aria-current="page"'),route);
        assert.equal(menu.includes('(introduction)'),!exists,route);
        if(exists)equivalentVersionLinks++;else introductionFallbacks++;
    }
    assert.equal(equivalentVersionLinks,104);assert.equal(introductionFallbacks,5);
    return {files,titleIds,stats:{files:Object.keys(files).length,pages:manifest.length,links,fragments,equivalentVersionLinks,introductionFallbacks}};
}
async function freePort(){const s=createServer();await new Promise((r,j)=>{s.once('error',j);s.listen(0,'127.0.0.1',r);});const p=s.address().port;await new Promise(r=>s.close(r));return p;}
async function withServer(base,fn){
    const port=await freePort(),child=spawn(process.execPath,[cli,'preview',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
    try{await new Promise((r,j)=>{const t=setTimeout(()=>j(Error('Preview timeout')),10000);child.stdout.once('data',()=>{clearTimeout(t);r();});child.once('exit',()=>{clearTimeout(t);j(Error('Preview exited'));});});return await fn('http://127.0.0.1:'+port+base);}
    finally{child.kill();}
}
async function search(origin,base,stage){
    const ctx=await browser.newContext({viewport:{width:1280,height:760}}),rows=[];
    try{
        const p=await ctx.newPage();
        for(const spec of specs){
            const prefix=origin+spec.entry.slice(1);
            assert.equal((await p.goto(prefix+'_search/')).status(),200);
            const input=p.locator('#search-query'),list=p.locator('#search-results');await input.waitFor({state:'visible'});
            const all=await list.locator('a').count();
            for(const task of tasks){
                await input.fill(task.query);
                const results=await list.locator('li:not([hidden]) a').evaluateAll(a=>a.map(e=>({url:e.href,text:e.textContent})));
                assert.ok(results.every(r=>r.url.startsWith(prefix)),'cross-version result');
                const expected=task[spec.version];
                const rank=expected.length?results.findIndex(r=>expected.some(e=>r.url.split('#')[0]===prefix+e))+1:results.length===0?1:0;
                rows.push({stage,base,version:spec.version,query:task.query,expected,rank,results:results.length,top:results.slice(0,3).map(r=>({route:r.url.slice(prefix.length),text:r.text}))});
            }
            await p.locator('#search-clear').click();assert.equal(await list.locator('li:not([hidden]) a').count(),all);assert.equal(await input.inputValue(),'');
        }
    }finally{await ctx.close();}
    return rows;
}
async function http(origin,base){
    const added=['index/interfaces/DocumentOptions/','index/type-aliases/DocumentSlot/','index/type-aliases/SyncDocumentSlot/','index/type-aliases/StreamOptions/','index/type-aliases/HtmlResponseOptions/'];
    for(const route of [...added.map(r=>'api/'+r),'api/index/functions/renderToString/','v038/index/functions/renderToString/','api/render/','api/jsx-runtime/variables/jsxs/','api/_search/','v038/_search/']){
        const get=await fetch(origin+route),head=await fetch(origin+route,{method:'HEAD'});assert.equal(get.status,200);assert.equal(await get.text(),await readFile(path.join(output,route,'index.html'),'utf8'));assert.equal(head.status,200);assert.match(head.headers.get('content-type'),/text\/html/);
    }
    for(const r of added)assert.equal((await fetch(origin+'v038/'+r)).status,404);
    const render=await readFile(path.join(output,'api/render/index.html'),'utf8'),alias=await readFile(path.join(output,'api/jsx-runtime/variables/jsxs/index.html'),'utf8');
    assert.ok(render.includes('href="'+base+'api/index/interfaces/DocumentOptions/"'));assert.ok(alias.includes('href="'+base+'api/jsx-runtime/functions/jsx/"'));
    return {gets:11,heads:11,missingVersion404:5};
}
async function navigation(origin,base,stage){
    const latest=origin+'api/',old=origin+'v038/';
    for(const width of [320,1280]){
        const ctx=await browser.newContext({viewport:{width,height:760},javaScriptEnabled:false});
        try{
            const p=await ctx.newPage(),common='index/functions/renderToString/';
            await p.goto(latest+common);
            const nav=p.locator('nav.versions'),summary=nav.locator('summary');
            let focus=false;for(let i=0;i<12;i++){await p.keyboard.press('Tab');if(await summary.evaluate(e=>document.activeElement===e)){focus=true;break;}}assert.ok(focus);
            await p.keyboard.press('Enter');assert.equal(await nav.locator('details').getAttribute('open'),'');
            const target=nav.getByRole('link',{name:'0.3.8',exact:true});assert.equal(await target.getAttribute('href'),base+'v038/'+common);
            await target.focus();await p.keyboard.press('Enter');await p.waitForURL(old+common);
            await p.goto(latest+'index/type-aliases/HtmlResponseOptions/');
            await p.locator('nav.versions summary').focus();await p.keyboard.press('Space');
            const fallback=p.locator('nav.versions').getByRole('link',{name:/0\.3\.8.*introduction/});assert.equal(await fallback.getAttribute('href'),base+'v038/');
            await fallback.focus();await p.keyboard.press('Enter');await p.waitForURL(old);
            await p.goto(latest+'_search/');assert.equal(await p.locator('#search-controls').isVisible(),false);
            assert.ok(await p.locator('#search-results a[href="'+base+'api/index/type-aliases/HtmlResponseOptions/"]').count()>0);
            await p.goto(old+'_search/');assert.equal(await p.locator('#search-controls').isVisible(),false);
            assert.equal(await p.locator('#search-results a[href*="HtmlResponseOptions"]').count(),0);
        }finally{await ctx.close();}
    }
    console.log(JSON.stringify({stage,base,noJsVersionNavigation:2,staticSearchVersionScope:true}));
}
try{
    await mkdir(path.join(root,'input'));await mkdir(content);
    await writeFile(path.join(root,'tsconfig.json'),JSON.stringify({compilerOptions:{target:'ES2022',module:'NodeNext',moduleResolution:'NodeNext',strict:true,types:[]},include:['input/**/*.d.ts']}));
    for(const spec of specs){
        const to=path.join(root,'input',spec.key);await mkdir(to);await cp(path.join(spec.dir,'types'),path.join(to,'types'),{recursive:true});await copyFile(path.join(spec.dir,'package.json'),path.join(to,'package.json'));
    }
    console.log(JSON.stringify({taskHash,browser:browser.version(),taskCount:tasks.length}));
    let original;
    const stages=process.env.LUME_API_BASELINE_ONLY==='1'?['baseline']:['baseline','concise'];
    const baselineResults=new Map(),baselineFiles=new Map(),baselineIds=new Map();
    for(const stage of stages){
        const generated={};for(const spec of specs)generated[spec.key]=await generate(spec,stage);
        if(stage==='baseline')original=generated;
        else for(const spec of specs){
            const a=original[spec.key],b=generated[spec.key];assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort());
            let headingsChanged=0;
            for(const file of Object.keys(a))if(!a[file].equals(b[file])){
                assert.ok(file.endsWith('.md'));const before=a[file].toString().split('\n'),after=b[file].toString().split('\n');
                assert.ok(before[0].startsWith('# ')&&after[0].startsWith('# '));assert.deepEqual(before.slice(1),after.slice(1));headingsChanged++;
            }
            console.log(JSON.stringify({stage,version:spec.version,onlyH1Changes:headingsChanged,routeFiles:Object.keys(a).length}));
        }
        // Re-run unchanged inputs: all generated Markdown/license bytes identical.
        if(process.env.LUME_API_BASELINE_ONLY!=='1')for(const spec of specs)assert.deepEqual(hashes(await generate(spec,stage)),hashes(generated[spec.key]));
        for(const base of process.env.LUME_API_BASELINE_ONLY==='1'?['/']:['/','/project/']){
            await build(base);const g=await graph(base);
            if(process.env.LUME_API_BASELINE_ONLY!=='1'){await build(base);assert.deepEqual(hashes(await readFiles(output)),hashes(g.files));}
            const result=await withServer(base,async origin=>{const checks=await http(origin,base);await navigation(origin,base,stage);return {checks,rows:await search(origin,base,stage)};});
            const rows=result.rows;if(stage==='baseline'){baselineResults.set(base,rows);baselineFiles.set(base,Object.keys(g.files).sort());baselineIds.set(base,g.titleIds);}
            else {assert.deepEqual(Object.keys(g.files).sort(),baselineFiles.get(base));const oldIds=baselineIds.get(base);const titleIdsChanged=Object.keys(g.titleIds).filter(route=>oldIds[route]!==g.titleIds[route]);assert.equal(titleIdsChanged.length,89);console.log(JSON.stringify({stage,base,titleIdsChanged:titleIdsChanged.length,example:[oldIds['/api/index/functions/renderToString/'],g.titleIds['/api/index/functions/renderToString/']]}));const prior=baselineResults.get(base);for(let i=0;i<rows.length;i++){const a=prior[i],b=rows[i];assert.equal(a.query,b.query);assert.equal(a.version,b.version);assert.ok(!a.rank||(b.rank&&b.rank<=a.rank),'rank regression: '+b.query);}}
            for(const row of rows)console.log(JSON.stringify(row));
            for(const spec of specs){
                const r=rows.filter(r=>r.version===spec.version),top1=r.filter(x=>x.rank===1).length,top3=r.filter(x=>x.rank>0&&x.rank<=3).length,found=r.filter(x=>x.rank>0).length;
                console.log(JSON.stringify({stage,base,version:spec.version,total:r.length,top1,top3,found,mrr:r.reduce((n,x)=>n+(x.rank?1/x.rank:0),0)/r.length,...g.stats,...result.checks}));
            }
        }
    }
}finally{await browser.close();await rm(root,{recursive:true,force:true});}
