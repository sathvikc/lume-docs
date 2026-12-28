import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,readdir,rm,stat} from 'node:fs/promises';
import {request} from 'node:http';
import {connect,createServer} from 'node:net';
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
 await write('docs/dot.png',png);await write('light.png',png);await write('dark.png',Buffer.concat([png,Buffer.from('marker')]));await write('theme.css','article { color: blue; }');await write('public.mjs','export const publicValue = 1;');await write('secret.txt','private marker');
 return {root,write,png};
}
async function files(root,rel=''){
 const result=[];for(const e of await readdir(path.join(root,rel),{withFileTypes:true})){
    const name=rel+e.name;if(e.isDirectory())result.push(...await files(root,name+'/'));else result.push([name,await readFile(path.join(root,name))]);
 }return result;
}
function raw(url,target,{method='GET',headers={},body,agent}={}){
 const u=new URL(url);
 return new Promise((resolve,reject)=>{
    const req=request({hostname:u.hostname,port:u.port,path:target,method,headers,agent},res=>{
        const chunks=[];res.on('data',x=>chunks.push(x));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}));res.on('error',reject);
    });req.on('error',reject);req.end(body);
 });
}
const publicPath=(base,file)=>base+(file==='index.html'?'':file.endsWith('/index.html')?file.slice(0,-10):file);

test('serve shares exact build outputs and retains a validated snapshot without output writes or request-time IO',async t=>{
 const {root,write,png}=await fixture(t);let hooks=0;
 const config={base:'/project/',title:'Snapshot',siteUrl:'https://docs.example.invalid/project/',sitemap:true,
    search:'body',redirects:{'/old/':'/guide/#user-content-details'},downloads:['public.mjs'],
    theme:{css:'theme.css',logo:{light:'light.png',dark:'dark.png'},copyCode:true,pageLinks({route}){hooks++;return [{text:'Known',href:route}];}}};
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
 await write('docs/index.md','# Changed');await write('docs/dot.png','changed');await write('theme.css','changed');await write('dark.png','changed');await write('public.mjs','changed');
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
 // The assertion is about the listener, not a previously used keep-alive socket.
 await assert.rejects(raw(handle.url,'/project/',{agent:false}),{code:'ECONNREFUSED'});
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


test('automatic trailing-dot routes match build and preview without admitting hidden or traversal paths',async t=>{
 for(const base of ['/','/project/']){
    const {root,write}=await fixture(t);
    await write('lume.config.mjs','export default '+JSON.stringify({base}));
    await write('docs/index.md','# Intro\n\n[Trailing dot](foo..md) [Two dots](bar...md) [Hyphen](hyphen-.md) [Underscore](underscore_.md) [File](asset..txt)');
    for(const f of ['foo..md','bar...md','hyphen-.md','underscore_.md'])await write('docs/'+f,'# '+f+'\n\nKnown reading page');
    await write('docs/asset..txt','public dotted asset');
    await write('docs/.hidden.md','# Private hidden marker');
    await build({base},root);
    const out=path.join(root,'dist-docs'),entry=await readFile(path.join(out,'index.html'),'utf8');
    for(const p of ['foo./','bar../','hyphen-/','underscore_/','asset..txt'])assert.ok(entry.includes('href="'+base+p+'"'),p);
    const socket=createServer();await new Promise(resolve=>socket.listen(0,'127.0.0.1',resolve));
    const port=socket.address().port;await new Promise(resolve=>socket.close(resolve));
    const preview=spawn(process.execPath,[cli,'preview',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
    t.after(()=>preview.kill());
    const previewUrl=await new Promise((resolve,reject)=>{
        let log='',errors='';const timer=setTimeout(()=>reject(Error('Preview startup timeout '+errors)),10000);
        preview.stderr.on('data',d=>errors+=d);preview.stdout.on('data',d=>{log+=d;if(log.includes('Preview: ')){clearTimeout(timer);resolve('http://127.0.0.1:'+port);}});
        preview.once('exit',code=>{clearTimeout(timer);reject(Error('Preview exited '+code+' '+errors));});
    });
    const handle=await serve({base},root,{port:0});t.after(()=>handle.close());
    for(const [file,targets] of [
        ['foo./index.html',['foo./','foo.','foo./index.html','foo%2e/','foo%2E/index.html']],
        ['bar../index.html',['bar../','bar%2e%2e/']],
        ['hyphen-/index.html',['hyphen-/']],['underscore_/index.html',['underscore_/']],
        ['asset..txt',['asset..txt','asset%2e%2etxt']]
    ]){
        const expected=await readFile(path.join(out,file));
        for(const target of targets)for(const url of [previewUrl,handle.url]){
            const get=await raw(url,base+target),head=await raw(url,base+target,{method:'HEAD'});
            assert.equal(get.status,200,base+target+' '+url);assert.deepEqual(get.body,expected);
            assert.equal(head.status,200);assert.equal(head.headers['content-type'],get.headers['content-type']);assert.equal(head.body.length,0);
            if(url===handle.url)assert.equal(head.headers['content-length'],String(expected.length));
        }
    }
    const fallback=await readFile(path.join(out,'404.html'));
    for(const p of ['unknown./','foo.../','unknown%2e/']){const get=await raw(handle.url,base+p);assert.equal(get.status,404);assert.deepEqual(get.body,fallback);}
    for(const p of ['.hidden/','%2ehidden/','.nojekyll','foo./../','foo./%2e%2e/','%2e/','%2e%2e/','foo.%2findex.html','foo.%5cindex.html','foo%252e/','foo.%252findex.html','foo.%00/','foo.%0a/','foo.//index.html','foo./.hidden/']){
        for(const method of ['GET','HEAD']){const response=await raw(handle.url,base+p,{method});assert.equal(response.status,404,p);if(method==='HEAD')assert.equal(response.body.length,0);else{assert.notDeepEqual(response.body,fallback,p);assert.doesNotMatch(response.body.toString(),/Private hidden marker|Known reading page/);}}
    }
    await handle.close();preview.kill();await new Promise(resolve=>preview.once('exit',resolve));
 }
});

test('explicit startup prerender selects exact reading routes only and preserves HTTP output',async t=>{
 const {root,write}=await fixture(t);
 await write('docs/foo..md','# Dotted page');
 const config={base:'/project/',search:true,redirects:{'/old/':'/guide/'}};
 await build(config,root);
 const baseline=await files(path.join(root,'dist-docs'));
 for(const bad of ['/',null,{},[null],new Array(1),['/guide/','/guide/']])
    await assert.rejects(serve(config,root,{port:0,prerender:bad}),/prerender/i);
 for(const bad of ['/project/guide/','/guide','/old/','/_search/','/missing/','/%67uide/','/*','/../','/foo%2e/'])
    await assert.rejects(serve(config,root,{port:0,prerender:[bad]}),/Unknown prerender/);
 const selected=['/','/foo./'];
 const handle=await serve(config,root,{port:0,prerender:Object.freeze(selected)});t.after(()=>handle.close());
 for(const [file,bytes] of baseline.filter(([file])=>!file.startsWith('.'))){
    const url=publicPath(config.base,file);
    for(const method of ['GET','HEAD']){
        const response=await raw(handle.url,url,{method});
        assert.equal(response.status,file==='404.html'?404:200,file);
        assert.equal(response.headers['content-length'],String(bytes.length));
        assert.deepEqual(response.body,method==='HEAD'?Buffer.alloc(0):bytes);
    }
 }
 for(const name of ['foo./','foo%2e/','foo.','foo./index.html']){
    const response=await raw(handle.url,config.base+name);assert.equal(response.status,200);
    assert.deepEqual(response.body,baseline.find(([f])=>f==='foo./index.html')[1]);
 }
 for(const name of ['foo./../','foo.%252findex.html','.hidden/','foo.../'])assert.equal((await raw(handle.url,config.base+name)).status,404);
 await handle.close();
});
