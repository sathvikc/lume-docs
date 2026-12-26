// Exact-pinned author-only probe. Not a general converter or upload service.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {createServer} from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const [module,name]=process.argv.slice(2);
const {convert}=await import(pathToFileURL(path.resolve(module)));
const render=source=>convert(source,{safe:'secure',backend:'html5',standalone:false});
const pins={
    architecture:'6d1bee157821d561f032976514694b628bd39c83',
    'bean-injection':'6695d1f4cb620bd1cb85bc4b35a5d915328c442b',
    'bean-integration':'2ed5e6ef49f4b2815742156dedbe0ba947cb05bc'
};
if(name==='control'){
    const dir=await mkdtemp(path.join(os.tmpdir(),'lume-adoc-control-'));
    let requests=0;
    const server=createServer((req,res)=>{requests++;res.end('SYNTHETIC_REMOTE_CONTENT_5129');});
    try{
        const file=path.join(dir,'private-control.txt');
        await writeFile(file,'SYNTHETIC_LOCAL_CONTENT_5129');
        await new Promise(r=>server.listen(0,'127.0.0.1',r));
        const url='http://127.0.0.1:'+server.address().port+'/x';
        const input='= Probe\n\ninclude::'+file+'[]\n\ninclude::'+url+'[]\n\nimage::'+url+'[control]\n\n++++\n<script>document.title="marker"</script>\n++++\n';
        const html=await render(input);
        assert.ok(!html.includes('SYNTHETIC_LOCAL_CONTENT_5129')&&!html.includes('SYNTHETIC_REMOTE_CONTENT_5129'));
        assert.equal(requests,0);
        // SECURE leaves include references and passthrough markup; neither is publishable.
        assert.ok(html.includes(file)&&html.includes(url)&&html.includes('<script>'));
        console.log(JSON.stringify({requests,localContent:false,remoteContent:false,localPathInOutput:true,remoteReferenceInOutput:true,rawScriptInOutput:true}));
    }finally{server.closeAllConnections();server.close();await rm(dir,{recursive:true,force:true});}
}else{
    if(!Object.hasOwn(pins,name))throw Error('Refuse unreviewed source: '+name);
    const chunks=[];let bytes=0;
    for await(const c of process.stdin){bytes+=c.length;if(bytes>128*1024)throw Error('Source size cap');chunks.push(c);}
    const input=Buffer.concat(chunks);
    const sha=createHash('sha1').update('blob '+input.length+'\0').update(input).digest('hex');
    if(sha!==pins[name])throw Error('Refuse unreviewed source bytes');
    const html=await render(new TextDecoder('utf-8',{fatal:true}).decode(input));
    if(Buffer.byteLength(html)>2*1024*1024)throw Error('Output size cap');
    process.stdout.write(html);
}
