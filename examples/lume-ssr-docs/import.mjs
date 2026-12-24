// Import the selected public docs from a local Lume-SSR Git checkout.
// The checkout's working tree is not used or modified.
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

export const commit='db2be5d732a924c6349e543c14c42c86828df419';
export const files=['README.md','CHANGELOG.md','docs/api-reference.md','docs/client-hydration.md','docs/extending.md','docs/portability.md'];
const linkedFiles=['SECURITY.md','bench/README.md','docs/design/EVOLUTION.md','examples/standalone.mjs',
    'examples/inventory/README.md','examples/ordered-report/README.md','examples/selective-enhancement/README.md','examples/static-docs/README.md'];
export async function importDocs(checkout,destination,base='/'){
    const git=(...args)=>execFileSync('git',['-C',checkout,...args],{maxBuffer:8*1024*1024});
    if(git('rev-parse',commit+'^{commit}').toString().trim()!==commit)throw Error('Pinned SSR commit unavailable');
    // Verify omitted sources exist without opening them.
    for(const file of linkedFiles)git('cat-file','-e',commit+':'+file);
    const config={title:'Lume-SSR 0.1.1',source:'docs',base,githubSource:{
        repository:'sathvikc/lume-ssr',commit,refs:['evolution/standalone-ssr'],externalFiles:linkedFiles
    }};
    await mkdir(destination); // existing destination is never overwritten
    try{
        const manifest=[];
        for(const file of files){
            const content=git('show',commit+':'+file), dest=path.join(destination,'docs',file);
            await mkdir(path.dirname(dest),{recursive:true});
            await writeFile(dest,content,{flag:'wx'});
            manifest.push({path:file,sha256:createHash('sha256').update(content).digest('hex')});
        }
        await writeFile(path.join(destination,'lume.config.mjs'),'export default '+JSON.stringify(config,null,2)+';\n',{flag:'wx'});
        await writeFile(path.join(destination,'source-manifest.json'),JSON.stringify({repository:config.githubSource.repository,commit,files:manifest},null,2)+'\n',{flag:'wx'});
        return config;
    }catch(error){
        // Destination was created by this import and contains no prior files.
        await rm(destination,{recursive:true,force:true});
        throw error;
    }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
    const [checkout,dest,base='/']=process.argv.slice(2);
    if(!checkout||!dest)throw Error('Usage: node import.mjs <SSR checkout> <new directory> [base]');
    await importDocs(checkout,dest,base);
    console.log('Imported',files.length,'unchanged Markdown files at',commit);
}
