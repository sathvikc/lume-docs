#!/usr/bin/env node
import { readFile,writeFile,mkdir,lstat,realpath } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build,check,normalizeConfig } from './index.js';
import { ownedOutput } from './output.js';
const cwd=process.cwd();
const command=process.argv[2];
const help='Usage: lume-docs init | build | check | preview [port]';
async function config(){try{await lstat(path.join(cwd,'lume.config.mjs'));}catch(e){if(e.code==='ENOENT')return {};throw e;}return (await import(pathToFileURL(path.join(cwd,'lume.config.mjs')))).default;}
async function init(){
    const entries=[['lume.config.mjs',"export default { title: 'My project', source: 'docs', base: '/' };\n"],['docs/index.md','# Welcome\n\nWrite your documentation here.\n']];
    for(const [f] of entries){try{await lstat(path.join(cwd,f));throw new Error('Already exists: '+f);}catch(e){if(e.code!=='ENOENT')throw e;}}
    try{const dir=await lstat(path.join(cwd,'docs'));if(!dir.isDirectory()||dir.isSymbolicLink())throw new Error('Invalid docs directory');}catch(e){if(e.code!=='ENOENT')throw e;await mkdir(path.join(cwd,'docs'));}
    for(const [f,content] of entries)await writeFile(path.join(cwd,f),content,{flag:'wx'});
    console.log('Created lume.config.mjs and docs/index.md');
}
async function preview(c,port){
    if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid port');
    const root=await realpath(c.outDir);
    if(root!==c.outDir||!await ownedOutput(root))throw new Error('Invalid build output');
    const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.avif':'image/avif','.ico':'image/x-icon','.pdf':'application/pdf','.txt':'text/plain'};
    createServer(async(req,res)=>{
        try{
            if(!['GET','HEAD'].includes(req.method)||!await ownedOutput(root))throw Error();
            const p=req.url.split('?')[0];if(!p.startsWith(c.base)||/%2f|%5c/i.test(p))throw Error();
            let rel=decodeURIComponent(p.slice(c.base.length));
            if(rel.split('/').some(s=>s.startsWith('.')||s.includes('\\')||s.includes('\0')))throw Error();
            let full=path.resolve(root,rel);
            if(!full.startsWith(root+path.sep)&&full!==root)throw Error();
            if((await lstat(full)).isDirectory())full=path.join(full,'index.html');
            if(await realpath(full)!==full||!(await lstat(full)).isFile())throw Error();
            const data=await readFile(full);res.writeHead(200,{'Content-Type':mime[path.extname(full)]??'application/octet-stream','X-Content-Type-Options':'nosniff'});res.end(req.method==='HEAD'?undefined:data);
        }catch{res.writeHead(404,{'Content-Type':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff'});res.end(req.method==='HEAD'?undefined:'<!doctype html><html lang="en"><title>Page not found</title><h1>Page not found</h1></html>');}
    }).listen(port,'127.0.0.1',()=>console.log('Preview: http://127.0.0.1:'+port+c.base.slice(0,-1)+c.entry));
}
try{
    if(command==='--version')console.log('0.4.0');
    else if(command==='init')await init();
    else if(command==='build'||command==='check'){const r=await (command==='build'?build:check)(await config(),cwd);console.log(command+': '+r.pages+' pages, '+r.assets+' assets');for(const link of r.unavailableLinks??[])console.warn('Unavailable source link: '+(link.collection?link.collection+' ':'')+link.file+' → '+link.href+' ('+link.commit+')');}
    else if(command==='preview')await preview(await normalizeConfig(await config(),cwd),Number(process.argv[3]??4173));
    else {console.log(help);if(command&&command!=='--help')process.exitCode=1;}
}catch(e){console.error(e.message);process.exitCode=1;}
