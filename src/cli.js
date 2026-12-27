#!/usr/bin/env node
import { readFile,writeFile,mkdir,lstat,realpath } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build,check,normalizeConfig,serve } from './index.js';
import { ownedOutput } from './output.js';
import { inspectSource, printInspection } from './inspect.js';
import { watchPreview } from './watch-preview.js';
import { refreshPage,revisionHeader } from './preview-refresh.js';
import { previewRevision,readWatched } from './preview-files.js';
const cwd=process.cwd();
const command=process.argv[2];
const args=process.argv.slice(3);
const isPortArgument=arg=>arg.length>0&&arg.length<=5&&!/\D/.test(arg);
const help='Usage: lume-docs init | build | check [--all-links] | inspect [source] [--json] | preview [port] [--watch] | serve [port]';
async function config(){
    const file=path.join(cwd,'lume.config.mjs');
    try{await lstat(file);}catch(e){if(e.code==='ENOENT')return {};throw e;}
    const module=await import(pathToFileURL(file));
    if(!Object.hasOwn(module,'default'))throw new Error('lume.config.mjs must use a default export. Add `export default config` or `export default { ... }`.');
    return module.default;
}
async function init(){
    const entries=[['lume.config.mjs',"/** @type {import('lume-docs').Config} */\nconst config = { title: 'My project', source: 'docs', base: '/' };\nexport default config;\n"],['docs/index.md','# Welcome\n\nWrite your documentation here.\n']];
    for(const [f] of entries){try{await lstat(path.join(cwd,f));throw new Error('Already exists: '+f);}catch(e){if(e.code!=='ENOENT')throw e;}}
    try{const dir=await lstat(path.join(cwd,'docs'));if(!dir.isDirectory()||dir.isSymbolicLink())throw new Error('Invalid docs directory');}catch(e){if(e.code!=='ENOENT')throw e;await mkdir(path.join(cwd,'docs'));}
    for(const [f,content] of entries)await writeFile(path.join(cwd,f),content,{flag:'wx'});
    console.log('Created lume.config.mjs and docs/index.md');
}
async function preview(c,port,watch=false){
    if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid port');
    const root=await realpath(c.outDir);
    if(root!==c.outDir||!await ownedOutput(root))throw new Error('Invalid build output');
    const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.xml':'application/xml; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.avif':'image/avif','.ico':'image/x-icon','.pdf':'application/pdf','.txt':'text/plain'};
    const revision=watch?previewRevision():undefined;
    const lock=path.join(c.root,'.lume-build-lock');
    const notFound='<!doctype html><html lang="en"><title>Page not found</title><h1>Page not found</h1></html>';
    const unavailable=`<!doctype html><html lang="en"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'"><title>Preview temporarily unavailable</title><h1>Preview temporarily unavailable</h1><p>Refresh after the build finishes.</p></html>`;
    const server=createServer(async(req,res)=>{
        let localRequest=false;
        try{
            if(!['GET','HEAD'].includes(req.method)||!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)||(!watch&&!await ownedOutput(root)))throw Error();
            const p=req.url.split('?')[0];if(!p.startsWith(c.base)||/%2f|%5c/i.test(p))throw Error();
            let rel=decodeURIComponent(p.slice(c.base.length));
            if(rel.split('/').some(s=>s.startsWith('.')||s.includes('\\')||s.includes('\0')))throw Error();
            let full=path.resolve(root,rel);
            if(!full.startsWith(root+path.sep)&&full!==root)throw Error();
            if(watch){
                const r=await readWatched(root,full,lock,req.method==='HEAD',revision);
                const headers={'Content-Type':mime[r.extension]??'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
                if(r.revision)headers[revisionHeader]=r.revision;
                if(r.status===503)headers['Retry-After']='1';
                const body=req.method==='HEAD'?undefined:r.status===503?unavailable:r.status===404?r.data??notFound:r.revision?refreshPage(r.data,r.revision):r.data;
                res.writeHead(r.status,headers);res.end(body);return;
            }
            localRequest=true;
            if((await lstat(full)).isDirectory())full=path.join(full,'index.html');
            if(await realpath(full)!==full||!(await lstat(full)).isFile())throw Error();
            const data=await readFile(full);res.writeHead(200,{'Content-Type':mime[path.extname(full)]??'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(req.method==='HEAD'?undefined:data);
        }catch{
            let fallback=notFound;
            // A valid local miss uses the same fixed generated error page as
            // static hosting. Invalid requests keep the constant fallback.
            // Never resolve a request-derived error path or symlinked fallback.
            if(localRequest)try{
                const file=path.join(root,'404.html');
                if(await ownedOutput(root)&&await realpath(file)===file&&(await lstat(file)).isFile())fallback=await readFile(file);
            }catch{}
            res.writeHead(404,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
            res.end(req.method==='HEAD'?undefined:fallback);
        }
    });
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
    console.log('Preview: http://127.0.0.1:'+port+c.base.slice(0,-1)+c.entry);
    return server;
}
try{
    if(command==='--version'){
        if(args.length)throw Error(help);
        console.log(JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version);
    }else if(command==='init'){
        if(args.length)throw Error(help);
        await init();
    }else if(command==='build'||command==='check'){
        const allLinks=command==='check'&&args.length===1&&args[0]==='--all-links';
        if(args.length&&!allLinks)throw Error(help);
        const raw=await config(),r=command==='build'?await build(raw,cwd):await check(raw,cwd,allLinks?{allLinks:true}:undefined);
        console.log(command+': '+r.pages+' pages, '+r.assets+' assets');
        for(const link of r.unavailableLinks??[])console.warn('Unavailable source link: '+(link.collection?link.collection+' ':'')+link.file+' → '+link.href+' ('+link.commit+')');
    }
    else if(command==='inspect'){
        const sources=args.filter(arg=>arg!=='--json');
        if(sources.length>1||sources.some(arg=>arg.startsWith('-'))||args.filter(arg=>arg==='--json').length>1)throw Error(help);
        const report=await inspectSource(sources[0],cwd);
        console.log(args.includes('--json')?JSON.stringify(report,null,2):printInspection(report));
    }
    else if(command==='serve'){
        if(args.length>1||args.some(arg=>!isPortArgument(arg)))throw Error(help);
        const port=Number(args[0]??4173);
        if(port>65535)throw Error('Invalid port');
        const result=await serve(await config(),cwd,{port});
        console.log('Serve: '+result.url);
        for(const link of result.unavailableLinks??[])console.warn('Unavailable source link: '+(link.collection?link.collection+' ':'')+link.file+' → '+link.href+' ('+link.commit+')');
    }
    else if(command==='preview'){
        const watch=args.includes('--watch'),ports=args.filter(arg=>arg!=='--watch');
        if(ports.length>1||ports.some(arg=>!isPortArgument(arg))||args.filter(arg=>arg==='--watch').length>1)throw Error(help);
        const port=Number(ports[0]??4173);
        if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid port');
        const raw=await config(), c=await normalizeConfig(raw,cwd);
        if(watch)await watchPreview(raw,c,()=>preview(c,port,true));
        else await preview(c,port);
    }
    else {
        if(command==='--help'&&args.length)throw Error(help);
        console.log(help);if(command&&command!=='--help')process.exitCode=1;
    }
}catch(e){console.error(e.message);process.exitCode=1;}
