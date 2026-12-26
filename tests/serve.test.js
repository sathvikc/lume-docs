import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,readdir,rm,stat} from 'node:fs/promises';
import {request} from 'node:http';
import {connect} from 'node:net';
import {spawn} from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {build,serve} from '../src/index.js';

const cli=fileURLToPath(new URL('../src/cli.js',import.meta.url));
async function fixture(t){
 const root=await mkdtemp(path.join(os.tmpdir(),'lume-docs-serve-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(path.join(root,'docs'));
 const write=(file,data)=>writeFile(path.join(root,file),data);
 await write('docs/index.md','# Intro\n\nGo to [Guide](guide.md#details).\n\n![Dot](dot.png)\n\n<script>alert(1)</script>');
 await write('docs/guide.md','# Guide\n\n## Details\n\n```js\nconst n = 1;\n```');
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aRZ8AAAAASUVORK5CYII=','base64');
 await write('docs/dot.png',png);await write('theme.css','article { color: blue; }');await write('public.mjs','export const publicValue = 1;');await write('secret.txt','private marker');
 return {root,write,png};
}
async function files(root,rel=''){
 const result=[];for(const e of await readdir(path.join(root,rel),{withFileTypes:true})){
    const name=rel+e.name;if(e.isDirectory())result.push(...await files(root,name+'/'));else result.push([name,await readFile(path.join(root,name))]);
 }return result;
}
function raw(url,target,{method='GET',headers={},body}={}){
 const u=new URL(url);
 return new Promise((resolve,reject)=>{
    const req=request({hostname:u.hostname,port:u.port,path:target,method,headers},res=>{
        const chunks=[];res.on('data',x=>chunks.push(x));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}));res.on('error',reject);
    });req.on('error',reject);req.end(body);
 });
}
const publicPath=(base,file)=>base+(file==='index.html'?'':file.endsWith('/index.html')?file.slice(0,-10):file);

test('serve shares exact build outputs and retains a validated snapshot without output writes or request-time IO',async t=>{
 const {root,write,png}=await fixture(t);let hooks=0;
 const config={base:'/project/',title:'Snapshot',siteUrl:'https://docs.example.invalid/project/',sitemap:true,
    search:'body',redirects:{'/old/':'/guide/#user-content-details'},downloads:['public.mjs'],
    theme:{css:'theme.css',copyCode:true,pageLinks({route}){hooks++;return [{text:'Known',href:route}];}}};
 await build(config,root);const out=path.join(root,'dist-docs'),baseline=await files(out);
 await rm(out,{recursive:true});hooks=0;
 const handle=await serve(config,root,{port:0});t.after(()=>handle.close());
 assert.match(handle.url,/^http:\/\/127\.0\.0\.1:\d+\/project\/$/);assert.equal(handle.pages,2);assert.equal(hooks,2);
 await assert.rejects(stat(out),{code:'ENOENT'});
 assert.ok(!(await readdir(root)).some(x=>x.startsWith('.lume-')));
 for(const [file,bytes] of baseline.filter(([file])=>!file.startsWith('.'))){
    const target=publicPath(config.base,file),response=await raw(handle.url,target);
    assert.equal(response.status,file==='404.html'?404:200,file);assert.deepEqual(response.body,bytes,file);
    assert.equal(response.headers['content-length'],String(bytes.length));assert.equal(response.headers['cache-control'],'private, no-store');assert.equal(response.headers['x-content-type-options'],'nosniff');
    const head=await raw(handle.url,target,{method:'HEAD'});
    assert.equal(head.status,response.status);assert.equal(head.headers['content-length'],response.headers['content-length']);assert.equal(head.headers['content-type'],response.headers['content-type']);assert.equal(head.body.length,0);
 }
 assert.equal(hooks,2);
 // Source and asset edits, author config mutation, and even unrelated output
 // created after startup cannot change the already validated generation.
 await write('docs/index.md','# Changed');await write('docs/dot.png','changed');await write('theme.css','changed');await write('public.mjs','changed');
 config.title='Changed';config.theme.copyCode=false;
 await mkdir(out);await write('dist-docs/sentinel','untouched');
 for(const [file,bytes] of baseline.filter(([file])=>!file.startsWith('.'))){
    const response=await raw(handle.url,publicPath('/project/',file));assert.deepEqual(response.body,bytes,file);
 }
 assert.equal(hooks,2);assert.equal(await readFile(path.join(out,'sentinel'),'utf8'),'untouched');
 const pngEntry=baseline.find(([file])=>path.basename(file)==='dot.png');assert.ok(pngEntry);assert.deepEqual(pngEntry[1],png);
 const invalid=await raw(handle.url,'/project/unknown/');assert.equal(invalid.status,404);
 assert.deepEqual(invalid.body,baseline.find(([file])=>file==='404.html')[1]);
 assert.doesNotMatch(invalid.body.toString(),/unknown/);
 await handle.close();await handle.close();
 await assert.rejects(raw(handle.url,'/project/'),{code:'ECONNREFUSED'});
});

test('serve admits only known mounted public paths, rejects methods/bodies and isolates request headers',async t=>{
 const {root}=await fixture(t);
 const handle=await serve({base:'/project/',siteUrl:'https://docs.example.invalid/project/',redirects:{}},root,{port:0});t.after(()=>handle.close());
 const expected=await raw(handle.url,'/project/guide/');
 assert.equal(expected.status,200);
 assert.match(expected.body.toString(),/https:\/\/docs\.example\.invalid\/project\/guide\//);
 for(const p of ['/project/guide','/project/guide/index.html','/project/%67uide/','/project/guide/?q=%3Cscript%3E']){
    const r=await raw(handle.url,p,{headers:{Cookie:'session=secret-marker',Authorization:'Bearer secret-marker','X-Forwarded-Host':'evil.invalid'}});
    assert.deepEqual(r.body,expected.body);assert.equal(r.status,200);assert.doesNotMatch(r.body.toString(),/secret-marker|evil\.invalid/);
 }
 for(const p of ['/project/../secret.txt','/project/%2e%2e/secret.txt','/project/%2Fsecret.txt','/project/%5csecret.txt','/project/%252e%252e/secret.txt','/project/%00','/project/%ZZ','/project//guide/','/project/.lume-docs-output','/project/.nojekyll','/project/secret.txt','/project/lume.config.mjs','/project/Guide/','/project','/outside','http://evil.invalid/project/']){
    const r=await raw(handle.url,p);assert.equal(r.status,404,p);assert.doesNotMatch(r.body.toString(),/private marker|evil\.invalid/);
 }
 const badHost=await raw(handle.url,'/project/guide/',{headers:{Host:'evil.invalid'}});assert.equal(badHost.status,404);assert.doesNotMatch(badHost.body.toString(),/evil/);
 for(const method of ['POST','PUT','OPTIONS','DELETE']){
    const r=await raw(handle.url,'/project/guide/',{method});assert.equal(r.status,405);assert.equal(r.headers.allow,'GET, HEAD');
 }
 const withBody=await raw(handle.url,'/project/guide/',{headers:{'Content-Length':'1'},body:'x'});assert.equal(withBody.status,400);
 const noHead=await raw(handle.url,'/project/%ZZ',{method:'HEAD'});assert.equal(noHead.status,404);assert.equal(noHead.body.length,0);
 // A disconnected client must not make subsequent readers fail.
 const u=new URL(handle.url);await new Promise((resolve,reject)=>{const socket=connect(Number(u.port),u.hostname,()=>{socket.write('GET /project/guide/ HTTP/1.1\r\nHost: '+u.host+'\r\n\r\n');socket.destroy();resolve();});socket.on('error',reject);});
 assert.deepEqual((await raw(handle.url,'/project/guide/')).body,expected.body);
});

test('serve validates before binding, reports invalid/occupied port, and CLI is explicit and loopback only',async t=>{
 const {root,write}=await fixture(t);
 for(const options of [{port:-1},{port:65536},{port:1.5},{port:'1'},{host:'0.0.0.0'}])await assert.rejects(serve({},root,options),/port/i);
 const handle=await serve({},root,{port:0});t.after(()=>handle.close());
 await assert.rejects(serve({},root,{port:Number(new URL(handle.url).port)}),{code:'EADDRINUSE'});
 const child=spawn(process.execPath,[cli,'serve','0'],{cwd:root,stdio:['ignore','pipe','pipe']});t.after(()=>child.kill());
 let log='',err='';child.stderr.on('data',b=>err+=b);
 const url=await new Promise((resolve,reject)=>{
    child.stdout.on('data',b=>{log+=b;const m=/Serve: (http:\/\/127\.0\.0\.1:\d+\/)/.exec(log);if(m)resolve(m[1]);});
    child.once('exit',code=>reject(Error('CLI exited '+code+' '+err)));
 });
 assert.equal((await raw(url,'/guide/')).status,200);
 await assert.rejects(stat(path.join(root,'dist-docs')),{code:'ENOENT'});
 child.kill();await new Promise(resolve=>child.once('exit',resolve));
 await write('docs/guide.md','# Guide\n\n## Details\n\n[broken](absent.md)');
 await assert.rejects(serve({},root,{port:0}),/absent\.md/);
 assert.equal((await raw(handle.url,'/guide/')).status,200);
});

test('known renderers execute only on matching requests and failures are fixed 500 responses',async t=>{
 const {listenDocs}=await import('../src/serve.js');let renders=0;
 const files=new Map([['index.html',()=>{renders++;return Buffer.from('<h1>Reading</h1>');}],
    ['broken/index.html',()=>{throw Error('/private/source.md secret-marker');}],['404.html',Buffer.from('<h1>Missing</h1>')]]);
 const handle=await listenDocs({base:'/',entry:'/',files,port:0});t.after(()=>handle.close());
 assert.equal(renders,0);
 assert.equal((await raw(handle.url,'/absent/')).status,404);assert.equal(renders,0);
 assert.equal((await raw(handle.url,'/',{method:'POST'})).status,405);assert.equal(renders,0);
 assert.equal((await raw(handle.url,'/')).body.toString(),'<h1>Reading</h1>');assert.equal(renders,1);
 const head=await raw(handle.url,'/',{method:'HEAD'});assert.equal(head.body.length,0);assert.equal(head.headers['content-length'],String(Buffer.byteLength('<h1>Reading</h1>')));assert.equal(renders,2);
 const failure=await raw(handle.url,'/broken/');assert.equal(failure.status,500);assert.doesNotMatch(failure.body.toString(),/private|source\.md|secret-marker/);
 assert.equal((await raw(handle.url,'/')).status,200);assert.equal(renders,3);
 await handle.close();assert.equal(files.size,0);
});
