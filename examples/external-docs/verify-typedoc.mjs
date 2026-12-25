// Optional build-time TypeDoc adoption proof. No package code is executed.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
import {mkdtemp,mkdir,readFile,writeFile,copyFile,cp,readdir,rm} from 'node:fs/promises';
import path from 'node:path';

const [toolsArg,cliArg]=process.argv.slice(2);
assert.ok(toolsArg&&cliArg,'Pass the separate generator-tools project and installed Lume Docs CLI');
const tools=path.resolve(toolsArg),cli=path.resolve(cliArg),modules=path.join(tools,'node_modules');
const require=createRequire(path.join(tools,'package.json'));
const ts=require('typescript');
const typedoc=path.join(modules,'typedoc','bin','typedoc');
const readJson=async f=>JSON.parse(await readFile(f,'utf8'));
const versions={'typedoc':'0.28.20','typedoc-plugin-markdown':'4.14.1','typescript':'5.9.3','lume-ssr':'0.3.8','mitt':'3.0.1'};
for(const [name,version] of Object.entries(versions))assert.equal((await readJson(path.join(modules,name,'package.json'))).version,version);
const lock=await readJson(path.join(tools,'package-lock.json'));
assert.equal(lock.packages['node_modules/mitt'].integrity,'sha512-vKivATfr97l2/QBCYAkXYDbrIWPM2IIKEl7YPhjCvKlG3kE2gm+uBo6nEXK3M5/Ffh/FLpKExzOQ3JJoJGFKBw==');
const expected={
    'lume-ssr':{'types/call-args.d.ts':'62651bbb24123912a66d73cb7ac490df986a17fe','types/index.d.ts':'987c72fbf4c4267026cccb5092fe5b6579659726','types/jsx-dev-runtime.d.ts':'e0a17cdeea80b9a6a2092f1791ad11625d8c98e4','types/jsx-runtime.d.ts':'d9b60ebcc9e40d47e9480c39e74765169f0c0c53','types/jsx.d.ts':'07e695cb68c6fe69bbef4fef66edd9561af5cea6','types/render.d.ts':'47d1bc198238b86527fc6b4f04d28cc77bd1a928','types/utils.d.ts':'d7c63b0f23c76f16eec104f3b08ef59a93137c71','LICENSE':'f8e51e5afd2bddaefaf7a6101eacff9d4a20ac98'},
    mitt:{'index.d.ts':'10dc70d2c038c39e54b3163f11c081be4b9677e4','LICENSE':'84c52fe2cf2c2b2bd658d4cbde20aade62584cf2'}
};
for(const [name,files] of Object.entries(expected))for(const [file,sha] of Object.entries(files)){
    const bytes=await readFile(path.join(modules,name,file));
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),sha,name+'/'+file);
}
const root=await mkdtemp(path.join(tools,'lume-typedoc-'));
const config={title:'API references',base:'/',source:'content',search:'body',headingIds:'github',navigation:[{title:'Guide',pages:[{file:'index.md'}]},{title:'Lume SSR API',directory:'ssr'},{title:'mitt API',directory:'mitt'}]};
const specs=[];
const output=path.join(root,'dist-docs'),content=path.join(root,'content');
const run=(bin,args,env={})=>{
    const r=spawnSync(process.execPath,[bin,...args],{cwd:root,env:{...process.env,...env},encoding:'utf8',timeout:60000});
    assert.ifError(r.error);assert.equal(r.status,0,r.stdout+'\n'+r.stderr);
    return r.stdout+'\n'+r.stderr;
};
async function configure(base){
    await writeFile(path.join(root,'lume.config.mjs'),'export default '+JSON.stringify({...config,base})+';\n');
}
async function generate(spec){
    const file=spec.key+'.typedoc.json';
    const log=run(typedoc,['--options',file]);
    const warnings=log.split('\n').filter(l=>l.includes('[warning]')&&!l.includes('Found '));
    if(spec.key==='ssr'){
        assert.equal(warnings.length,17);
        assert.ok(warnings.every(l=>l.includes('not included in the documentation')));
    }else assert.equal(warnings.length,0);
    await copyFile(path.join(root,spec.input,'LICENSE'),path.join(content,spec.key,'LICENSE.txt'));
    return warnings;
}
async function snapshot(dir,relative=''){
    const result={};
    for(const e of await readdir(dir,{withFileTypes:true})){
        const file=relative+e.name,p=path.join(dir,e.name);
        if(e.isDirectory())Object.assign(result,await snapshot(p,file+'/'));
        else result[file]=createHash('sha256').update(await readFile(p)).digest('hex');
    }
    return result;
}
async function build(base){
    await configure(base);assert.match(run(cli,['check']),/check:/);assert.match(run(cli,['build']),/build:/);
}
function collectIds(node,map){
    if(typeof node.id==='number')map.set(node.id,node);
    for(const c of node.children??[])collectIds(c,map);
}
const sortedUnique=a=>[...new Set(a)].sort();
async function verifyPublicExports(spec){
    const project=await readJson(path.join(root,spec.key+'-reflections.json'));
    const entries=spec.entries.map(p=>path.join(root,p));
    const program=ts.createProgram(entries,{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.NodeNext,moduleResolution:ts.ModuleResolutionKind.NodeNext,strict:true,types:[]});
    const errors=ts.getPreEmitDiagnostics(program);assert.equal(errors.length,0,ts.formatDiagnosticsWithColorAndContext(errors,{getCanonicalFileName:f=>f,getCurrentDirectory:()=>root,getNewLine:()=>'\n'}));
    const checker=program.getTypeChecker(),byId=new Map();collectIds(project,byId);
    let exported=0,functionExports=0,signatures=0,reexports=0,jsxsAliasVerified=false;
    for(const file of entries){
        const src=program.getSourceFile(file),symbol=checker.getSymbolAtLocation(src);
        const module=entries.length===1?project:project.children.find(c=>c.name===path.basename(file,'.d.ts'));
        assert.ok(module,file);
        const symbols=checker.getExportsOfModule(symbol),children=module.children??[];
        assert.deepEqual(sortedUnique(children.map(c=>c.name)),sortedUnique(symbols.map(s=>s.getName())),file);
        exported+=symbols.length;
        for(const sym of symbols){
            const name=sym.getName(),refs=children.filter(c=>c.name===name);
            const alias=refs.find(c=>c.kind===4194304);
            if(alias){assert.ok(byId.has(alias.target),name);reexports++;}
            const fn=refs.find(c=>c.kind===64)??(alias?byId.get(alias.target):undefined);
            if(spec.key==='ssr'&&path.basename(file)==='jsx-runtime.d.ts'&&name==='jsxs'){
                const variable=refs.find(c=>c.kind===32),query=variable?.type;
                assert.equal(query?.type,'query');const target=byId.get(query.queryType.target);
                assert.equal(target?.name,'jsx');assert.equal(target.signatures.length,2);
                const type=checker.getTypeOfSymbolAtLocation(sym,sym.valueDeclaration??sym.declarations[0]);
                assert.equal(checker.getSignaturesOfType(type,ts.SignatureKind.Call).length,2);
                const md=await readFile(path.join(content,'ssr','jsx-runtime','variables','jsxs.md'),'utf8');
                assert.match(md,/\*typeof\* \[`jsx`\]\(\.\.\/functions\/jsx\.md\)/);
                jsxsAliasVerified=true;
            }
            if(fn?.kind!==64)continue;
            const resolved=sym.flags&ts.SymbolFlags.Alias?checker.getAliasedSymbol(sym):sym;
            const type=checker.getTypeOfSymbolAtLocation(resolved,resolved.valueDeclaration??resolved.declarations[0]);
            const actual=checker.getSignaturesOfType(type,ts.SignatureKind.Call).length;
            assert.equal(fn.signatures?.length,actual,file+' '+name);functionExports++;signatures+=actual;
            // Direct functions with overloads must render all call signatures.
            if(!alias&&actual>1){
                const folder=entries.length===1?'':path.basename(file,'.d.ts');
                const md=await readFile(path.join(content,spec.key,folder,'functions',name+'.md'),'utf8');
                assert.equal((md.match(/^## Call Signature$/gm)??[]).length,actual,name);
            }
        }
        if(spec.key==='mitt'){
            const iface=symbols.find(s=>s.getName()==='Emitter'),model=children.find(c=>c.name==='Emitter');
            const declared=checker.getDeclaredTypeOfSymbol(iface);
            const md=await readFile(path.join(content,'mitt','interfaces','Emitter.md'),'utf8');
            for(const name of ['emit','off','on']){
                const member=checker.getPropertyOfType(declared,name),reflection=model.children.find(c=>c.name===name);
                const n=checker.getSignaturesOfType(checker.getTypeOfSymbolAtLocation(member,member.declarations[0]),ts.SignatureKind.Call).length;
                assert.equal(n,2);assert.equal(reflection.signatures.length,n);
                const section=md.split('### '+name+'()')[1].split(/^### /m)[0];assert.equal((section.match(/^#### Call Signature$/gm)??[]).length,n);
            }
        }
    }
    if(spec.key==='ssr')assert.ok(jsxsAliasVerified);
    return {exported,functionExports,signatures,reexports,...(jsxsAliasVerified?{jsxsAliasVerified}: {})};
}
// The generator emits predictable quoted href/id attributes; verify the
// generated local graph independently of Lume Docs' own Markdown checker.
async function verifyHtml(base){
    const entries=await snapshot(output),pages=new Map();
    for(const file of Object.keys(entries).filter(f=>f.endsWith('.html'))){
        const html=await readFile(path.join(output,file),'utf8');
        const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
        assert.equal(new Set(ids).size,ids.length,file);
        pages.set(file,{html,ids:new Set(ids)});
    }
    let links=0,fragments=0;
    for(const [file,{html}] of pages){
        const route=file.endsWith('index.html')?file.slice(0,-10):file;
        const current='http://127.0.0.1'+base+route;
        for(const [,href] of html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)){
            const u=new URL(href,current);if(u.origin!=='http://127.0.0.1')continue;
            assert.ok(u.pathname.startsWith(base),href);
            const local=decodeURIComponent(u.pathname.slice(base.length)),target=local.endsWith('/')||!local?local+'index.html':local;
            assert.ok(Object.hasOwn(entries,target),file+' -> '+href);links++;
            if(u.hash){assert.ok(pages.get(target)?.ids.has(decodeURIComponent(u.hash.slice(1))),file+' -> '+href);fragments++;}
        }
    }
    const manifest=await readJson(path.join(output,'manifest.json'));
    for(const {route} of manifest)assert.doesNotMatch(pages.get(route.slice(1)+'index.html').html,/<script\b/);
    return {files:Object.keys(entries).length,readingPages:manifest.length,links,fragments};
}
async function freePort(){const server=createServer();await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r);});const port=server.address().port;await new Promise(r=>server.close(r));return port;}
async function http(base,missing='mitt/functions/not-a-real-symbol/'){
    const port=await freePort(),child=spawn(process.execPath,[cli,'preview',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
    try{
        await new Promise((r,j)=>{const timer=setTimeout(()=>j(Error('Preview timeout')),10000);child.stdout.once('data',()=>{clearTimeout(timer);r();});child.once('exit',()=>{clearTimeout(timer);j(Error('Preview exited'));});});
        const origin='http://127.0.0.1:'+port+base;
        for(const route of ['', 'ssr/', 'ssr/index/functions/renderToString/', 'ssr/jsx-runtime/namespaces/JSX/', 'mitt/interfaces/Emitter/', '_search/']){
            const get=await fetch(origin+route),head=await fetch(origin+route,{method:'HEAD'});
            assert.equal(get.status,200);assert.equal(await get.text(),await readFile(path.join(output,route,'index.html'),'utf8'));
            assert.equal(head.status,200);assert.match(head.headers.get('content-type'),/text\/html/);
        }
        assert.equal((await fetch(origin+missing)).status,404);
    }finally{child.kill();}
}
try{
    await mkdir(content);await mkdir(path.join(root,'input'));
    for(const [name,key] of [['lume-ssr','ssr'],['mitt','mitt']]){
        const input='input/'+key,m=await readJson(path.join(modules,name,'package.json'));
        await mkdir(path.join(root,input));await copyFile(path.join(modules,name,'LICENSE'),path.join(root,input,'LICENSE'));await copyFile(path.join(modules,name,'package.json'),path.join(root,input,'package.json'));
        let entries;
        if(key==='ssr'){
            await cp(path.join(modules,name,'types'),path.join(root,input,'types'),{recursive:true});
            entries=Object.values(m.exports).map(e=>input+'/'+e.types.replace(/^\.\//,''));
            assert.equal(entries.length,6);
        }else{
            await copyFile(path.join(modules,name,m.typings),path.join(root,input,m.typings));entries=[input+'/'+m.typings];
        }
        specs.push({key,input,entries});
        await writeFile(path.join(root,key+'.typedoc.json'),JSON.stringify({name:name+' API',entryPoints:entries,tsconfig:'tsconfig.json',plugin:['typedoc-plugin-markdown'],out:'content/'+key,json:key+'-reflections.json',readme:'none',entryFileName:'index',hidePageHeader:true,hideBreadcrumbs:true,disableSources:true,cleanOutputDir:true}));
    }
    await writeFile(path.join(root,'tsconfig.json'),JSON.stringify({compilerOptions:{target:'ES2022',module:'NodeNext',moduleResolution:'NodeNext',strict:true,types:[]},include:['input/**/*.d.ts']}));
    await writeFile(path.join(content,'index.md'),'# API references\n\n[Lume SSR API](ssr/index.md) ([MIT license](ssr/LICENSE.txt)) from [967dc00](https://github.com/sathvikc/lume-ssr/tree/967dc00b0921cdb64264ab79636762c670ed16e7). [mitt API](mitt/index.md) ([MIT license](mitt/LICENSE.txt)) from [b240473](https://github.com/developit/mitt/tree/b240473b5707857ba2c6a8e6d707c28d1e39da49). Generated from the installed packages’ declarations.\n');
    for(const spec of specs){
        const warnings=await generate(spec),exports=await verifyPublicExports(spec);
        console.log(JSON.stringify({package:spec.key,markdown:Object.keys(await snapshot(path.join(content,spec.key))).filter(f=>f.endsWith('.md')).length,warnings: warnings.length,...exports}));
    }
    const original=await snapshot(content);
    for(const spec of specs)await generate(spec);assert.deepEqual(await snapshot(content),original);
    for(const base of ['/','/project/']){
        await build(base);const first=await snapshot(output),stats=await verifyHtml(base);await build(base);assert.deepEqual(await snapshot(output),first);await http(base);
        console.log(JSON.stringify({base,...stats,deterministic:true,gets:6,heads:6,missing404:1}));
    }
    const mitt=specs[1],decl=path.join(root,mitt.input,'index.d.ts'),before=await readFile(decl),baseline=await snapshot(output);
    // Modify only the copied declaration, never the original dependency.
    await writeFile(decl,Buffer.concat([before,Buffer.from('\n/** Controlled documentation probe. See {@link Emitter.emit} and {@link Handler}. */\nexport declare function docsProbe(value: string): number;\n')]));
    await generate(mitt);const probe=path.join(content,'mitt/functions/docsProbe.md');
    assert.match(await readFile(probe,'utf8'),/\.\.\/interfaces\/Emitter\.md#emit/);
    await build('/project/');const changed=await verifyHtml('/project/');
    assert.equal(changed.readingPages,63);
    assert.match(await readFile(path.join(output,'mitt/functions/docsProbe/index.html'),'utf8'),/href="\/project\/mitt\/interfaces\/Emitter\/#emit"/);
    assert.match(await readFile(path.join(output,'_search/index.html'),'utf8'),/docsProbe/);
    await writeFile(decl,before);await generate(mitt);assert.deepEqual(await snapshot(content),original);
    await build('/project/');assert.deepEqual(await snapshot(output),baseline);
    await assert.rejects(readFile(probe),{code:'ENOENT'});
    await assert.rejects(readFile(path.join(output,'mitt/functions/docsProbe/index.html')),{code:'ENOENT'});
    assert.doesNotMatch(await readFile(path.join(output,'_search/index.html'),'utf8'),/docsProbe/);
    await http('/project/','mitt/functions/docsProbe/');
    console.log(JSON.stringify({controlledAddition:true,methodFragment:true,searchAdded:true,restoredByteExact:true,staleMarkdown:false,staleHtml:false,staleSearch:false,staleRoute404:true}));
}finally{await rm(root,{recursive:true,force:true});}
