// Loopback only; raw requests select an exact generated-file map.
import {readdir,readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {gzipSync,brotliCompressSync,constants} from 'node:zlib';
import path from 'node:path';
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.txt':'text/plain; charset=utf-8','.xml':'application/xml','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg'};
export const compress=(data,encoding)=>encoding==='gzip'?gzipSync(data,{level:6}):encoding==='br'?brotliCompressSync(data,{params:{[constants.BROTLI_PARAM_QUALITY]:4}}):data;
export const textFile=file=>/\.(?:html|css|js|json|txt|xml|svg)$/i.test(file);
async function walk(dir,prefix=''){
 const result=[];for(const e of await readdir(path.join(dir,prefix),{withFileTypes:true})){const relative=prefix+e.name;if(e.isDirectory())result.push(...await walk(dir,relative+'/'));else if(e.isFile())result.push(relative);}
 return result.sort();
}
export async function serve(directory,base,encoding='identity'){
 const files=new Map(),cache=new Map(),requests=[];
 for(const file of await walk(directory)){const key=base+file;files.set(key,file);if(file.endsWith('index.html'))files.set(key.slice(0,-10),file);}
 const server=createServer(async(req,res)=>{
  const pathname=req.url.split('?')[0],file=files.get(pathname);
  if(!file||!['GET','HEAD'].includes(req.method)){requests.push({pathname,missing:true});res.writeHead(404);res.end();return;}
  const selected=textFile(file)&&encoding!=='identity'&&String(req.headers['accept-encoding']).includes(encoding)?encoding:'identity',key=file+' '+selected;
  try{let data=cache.get(key);if(!data){data=compress(await readFile(path.join(directory,file)),selected);cache.set(key,data);}
   requests.push({pathname,method:req.method,encoding:selected,bytes:req.method==='HEAD'?0:data.length});
   res.writeHead(200,{'Content-Type':types[path.extname(file)]??'application/octet-stream','Cache-Control':'public, max-age=600','X-Content-Type-Options':'nosniff','Content-Length':data.length,...(selected!=='identity'?{'Content-Encoding':selected,'Vary':'Accept-Encoding'}:{})});res.end(req.method==='HEAD'?undefined:data);
  }catch{res.writeHead(500);res.end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 return {origin:'http://127.0.0.1:'+server.address().port,requests,close:()=>new Promise(r=>server.close(r))};
}
