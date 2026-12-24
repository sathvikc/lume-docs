// Narrow, opt-in proof for two reviewed, immutable Lume.js demos. Not a
// generic HTML importer, executor, or post-build hook.
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import path from 'node:path';

export const revision='d03d08b05336e83635b9eafefc8f39daddde182f';
const demos=[['tic-tac-toe','Tic-tac-toe'],['template-list','Lists from a template']];
const packages={'lume-js':'src/index.js','lume-js/addons':'src/addons/index.js'};
const esc=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sha=(s,encoding='hex')=>createHash('sha256').update(s).digest(encoding);
const policy=(script,frame)=>{
    // srcdoc inherits the outer policy, including its script hash.
    return "default-src 'none'; script-src "+(script?"'sha256-"+sha(script,'base64')+"'":"'none'")+"; style-src 'unsafe-inline'; connect-src 'none'; img-src 'none'; font-src 'none'; object-src 'none'; worker-src 'none'; base-uri 'none'; form-action 'none'; frame-src "+(frame?"'self'":"'none'");
};
const styles='body{font:1rem/1.5 system-ui,sans-serif;margin:1rem auto;padding:0 1rem;max-width:64rem}a:focus-visible{outline:3px solid #2266bd}iframe{width:100%;height:42rem;border:1px solid #888;box-sizing:border-box}';
const outer=(title,content,csp)=>'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+esc(csp)+'"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'+esc(title)+'</title><style>'+styles+'</style></head><body><main>'+content+'</main></body></html>\n';
const source=(slug,file)=>'https://github.com/sathvikc/lume-js/blob/'+revision+'/examples/'+slug+'/'+file;
const exactly=(s,needle,replacement)=>{
    if(s.split(needle).length!==2)throw Error('Pinned demo shape did not match: '+needle);
    return s.replace(needle,()=>replacement);
};

export async function preparePinnedDemos(checkout){
    const read=file=>execFileSync('git',['-C',checkout,'show',revision+':'+file],{encoding:'utf8',maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']});
    const require=createRequire(path.join(path.resolve(checkout),'package.json'));
    const esbuild=require('esbuild');
    if(esbuild.version!=='0.25.12')throw Error('Use the version from the pinned upstream lockfile (esbuild 0.25.12)');
    // esbuild is an existing optional upstream development tool. All code
    // inputs are Git objects from the fixed revision, not working-tree files.
    const prepared=[];
    for(const [slug,title] of demos){
        const entry='examples/'+slug+'/main.js',htmlPath='examples/'+slug+'/index.html';
        const inputs=new Map();
        const pinned=file=>{
            if(!inputs.has(file))inputs.set(file,read(file));
            return inputs.get(file);
        };
        const bundle=await esbuild.build({
            entryPoints:[entry],bundle:true,write:false,format:'iife',platform:'browser',
            target:'es2020',legalComments:'inline',logLevel:'silent',plugins:[{
                name:'pinned-lume-only',setup(build){
                    build.onResolve({filter:/.*/},args=>{
                        let file;
                        if(args.kind==='entry-point'&&args.path===entry)file=entry;
                        else if(Object.hasOwn(packages,args.path))file=packages[args.path];
                        else if(args.namespace==='pinned'&&args.path.startsWith('.')){
                            file=path.posix.normalize(path.posix.join(path.posix.dirname(args.importer),args.path));
                            if(!/^src\/[a-zA-Z0-9_/-]+\.js$/.test(file))throw Error('Unexpected pinned relative import: '+file);
                        }else throw Error('Unexpected demo import: '+args.path);
                        return {path:file,namespace:'pinned'};
                    });
                    build.onLoad({filter:/.*/,namespace:'pinned'},args=>({contents:pinned(args.path),loader:'js'}));
                }
            }]
        });
        if(bundle.outputFiles.length!==1)throw Error('Expected one self-contained bundle');
        const script=bundle.outputFiles[0].text.replace(/\r\n?/g,'\n');
        if(/<\/script/i.test(script))throw Error('Unexpected script close sequence in pinned bundle');
        const css=pinned('examples/examples.css').replace(/\r\n?/g,'\n');
        if(/<\/style|@import|url\s*\(/i.test(css))throw Error('Unexpected linked style or URL in pinned CSS');
        const html=pinned(htmlPath).replace(/\r\n?/g,'\n');
        const license=pinned('LICENSE');
        if(license.includes('-->'))throw Error('Unexpected license close sequence');
        prepared.push({slug,title,script,css,html,license,inputs:[...inputs].sort(([a],[b])=>a.localeCompare(b)).map(([file,value])=>({path:file,sha256:sha(value)}))});
    }
    return prepared;
}

export async function proveRunnable(checkout,destination){
    const outputs=new Map(),evidence=[];
    for(const demo of await preparePinnedDemos(checkout)){
        const {slug,title,script,css,license}=demo;
        let html=demo.html;
        html=exactly(html,'<head>','<head>\n  <meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="'+esc(policy(script,false))+'">');
        html=exactly(html,'<link rel="stylesheet" href="../examples.css">','<style>'+css+'</style>');
        html=exactly(html,'<script type="module" src="./main.js"></script>','<script>'+script+'</script>');
        // Retain license notice in the same opaque-origin document (not a
        // separately navigable executable child). No source/child HTML files
        // are written to the host.
        html=exactly(html,'</body>','<!--\n'+license+'\n-->\n</body>');
        const body='<h1>'+esc(title)+'</h1><p><a href="../">All proof demos</a></p><p>Interactive proof from revision <code>'+revision.slice(0,7)+'</code>. Try sample values only. The preview is an isolated, temporary frame; no data is saved by this demo.</p><p><a href="'+source(slug,'index.html')+'">Pinned HTML source</a> · <a href="'+source(slug,'main.js')+'">Pinned JavaScript source</a></p><p>If JavaScript is disabled, the preview is static; the original source links above still work.</p><iframe title="'+esc(title)+' interactive example" sandbox="allow-scripts" referrerpolicy="no-referrer" srcdoc="'+esc(html)+'"></iframe>';
        outputs.set('examples/'+slug+'/index.html',outer(title,body,policy(script,true)));
        evidence.push({slug,inputs:demo.inputs,scriptSha256:sha(script),wrapperSha256:sha(outputs.get('examples/'+slug+'/index.html'))});
    }
    outputs.set('examples/index.html',outer('Pinned demo proof','<h1>Pinned demo proof</h1><p>Two isolated previews of the original Lume.js examples. This is a separate static proof, not the generated documentation catalogue.</p><ul>'+demos.map(([slug,title])=>'<li><a href="./'+slug+'/">'+esc(title)+'</a></li>').join('')+'</ul>',policy(null,false)));
    outputs.set('demo-proof.json',JSON.stringify({revision,esbuild:'0.25.12',demos:evidence},null,2)+'\n');
    // Write only to a new explicitly selected directory. No in-place
    // post-build changes to an ordinary Docs output; ignore no collisions.
    await mkdir(destination);
    try{
        for(const [relative,content] of outputs){
            const file=path.join(destination,relative);
            await mkdir(path.dirname(file),{recursive:true});
            await writeFile(file,content,{flag:'wx'});
        }
    }catch(error){await rm(destination,{force:true,recursive:true});throw error;}
    return evidence;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
    const [checkout,destination]=process.argv.slice(2);
    if(!checkout||!destination)throw Error('Usage: node prove-runnable.mjs <pinned Lume.js checkout> <new proof directory>');
    await proveRunnable(checkout,destination);
    console.log('Created two separate sandboxed demo wrappers.');
}
