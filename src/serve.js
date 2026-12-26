// Optional loopback HTTP delivery of a validated in-memory generation.
// Request strings can select only a known output key, never a filesystem path.
import {createServer} from 'node:http';
import path from 'node:path';

const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.xml':'application/xml; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.avif':'image/avif','.ico':'image/x-icon','.pdf':'application/pdf','.txt':'text/plain'};
const safeSegment=/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/;
const errorPage=title=>Buffer.from(`<!doctype html><html lang="en"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'"><title>${title}</title><h1>${title}</h1></html>`);
const invalid=errorPage('Page not found'),methodNotAllowed=errorPage('Method not allowed'),badRequest=errorPage('Bad request'),unavailable=errorPage('Page unavailable');

// The configured base itself is literal. Decode the remainder only once;
// validate every segment after decoding, including encoded dot and separator
// attacks. Never use URL pathname normalization or resolve a disk path.
function outputKey(url,base,files){
    if(typeof url!=='string'||url.length>8192||!url.startsWith(base))return;
    const raw=url.split('?')[0];
    if(!raw.startsWith(base)||/%2f|%5c/i.test(raw))return;
    let rel;
    try{rel=decodeURIComponent(raw.slice(base.length));}catch{return;}
    // A Markdown basename such as foo..md can emit foo./. The exact map
    // may contain that key, but dot-start segments and separators stay invalid.
    if(rel.split('/').some((s,i,a)=>s?!safeSegment.test(s):i!==a.length-1))return;
    const key=rel===''||rel.endsWith('/')?rel+'index.html':rel;
    // Like static preview, directory routes also accept their slashless
    // spelling and exact index.html file path. No case folding.
    return files.has(key)?key:files.has(rel+'/index.html')?rel+'/index.html':null;
}
function respond(req,res,status,body,type='text/html; charset=utf-8',extra={}){
    if(res.destroyed||req.aborted||res.writableEnded)return;
    res.writeHead(status,{'Content-Type':type,'Content-Length':body.length,
        'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',...extra});
    res.end(req.method==='HEAD'?undefined:body);
}

export async function listenDocs({base,entry,files,port}){
    const allowedHosts=new Set();
    const server=createServer({requestTimeout:10000,headersTimeout:10000,connectionsCheckingInterval:1000},(req,res)=>{
        // No body-consuming endpoints; close error connections with bodies
        // rather than buffer untrusted request content.
        if(!['GET','HEAD'].includes(req.method)){
            respond(req,res,405,methodNotAllowed,undefined,{Allow:'GET, HEAD',Connection:'close'});return;
        }
        if(req.headers['transfer-encoding']!==undefined||Number(req.headers['content-length']??0)!==0){
            respond(req,res,400,badRequest,undefined,{Connection:'close'});return;
        }
        if(!allowedHosts.has(req.headers.host)){
            respond(req,res,404,invalid);return;
        }
        const key=outputKey(req.url,base,files);
        if(key===undefined){respond(req,res,404,invalid);return;}
        try{
            if(res.destroyed||req.aborted)return;
            const value=files.get(key??'404.html');
            // A reading layout runs on request; everything else is materialized
            // during preparation. Errors never disclose source paths.
            const body=typeof value==='function'?value():value;
            respond(req,res,key===null||key==='404.html'?404:200,body,mime[path.extname(key??'404.html')]??'application/octet-stream');
        }catch{respond(req,res,500,unavailable);}
    });
    await new Promise((resolve,reject)=>{
        const error=e=>reject(e);
        server.once('error',error);
        server.listen(port,'127.0.0.1',()=>{
            server.off('error',error);
            const actual=server.address().port;
            allowedHosts.add('127.0.0.1:'+actual);allowedHosts.add('localhost:'+actual);
            resolve();
        });
    });
    const actual=server.address().port;
    let closing;
    const close=()=>closing??=new Promise((resolve,reject)=>{
        server.close(error=>{files.clear();if(error)reject(error);else resolve();});
        // The handle owns this loopback server. Explicit close terminates
        // remaining connections rather than retaining a snapshot indefinitely.
        server.closeAllConnections();
    });
    return {url:'http://127.0.0.1:'+actual+base.slice(0,-1)+entry,close};
}
