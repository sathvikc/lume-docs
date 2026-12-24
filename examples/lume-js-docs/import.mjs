// Copy exactly the public manifest pages for two pinned source snapshots.
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import path from 'node:path';

export const snapshots={
    latest:{commit:'7c25ae37a895cc199c3c706bbf8f6b71e7eb627e',ref:'v2.7.0',prefix:'/docs/'},
    next:{commit:'d03d08b05336e83635b9eafefc8f39daddde182f',ref:'main',prefix:'/docs/next/'}
};
const excluded=['CHANGELOG.md','AGENT_GUIDE.md','llms.txt','llms-full.txt'];
export async function importDocs(checkout,originalSite,destination,kind='latest',base='/'){
    const snapshot=snapshots[kind];if(!snapshot)throw Error('Expected latest or next');
    const {commit,ref,prefix}=snapshot;
    const git=(...args)=>execFileSync('git',['-C',checkout,...args],{maxBuffer:8*1024*1024});
    if(git('rev-parse',commit+'^{commit}').toString().trim()!==commit)throw Error('Pinned Lume.js commit unavailable');
    const upstream=JSON.parse(git('show',commit+':docs/manifest.json'));
    const navigation=upstream.sections.filter(s=>s.docIndex!==false).map(s=>({title:s.title,pages:s.entries.map(e=>({
        file:e.path,route:prefix+e.path.replace(/^docs\//,'').replace(/\.md$/,'/'),title:e.title
    }))}));
    navigation[0].pages.unshift({file:'docs/README.md',route:prefix,title:'Introduction'});
    const files=navigation.flatMap(s=>s.pages.map(p=>p.file));
    for(const file of excluded)git('cat-file','-e',commit+':'+file);
    const redirects={};
    if(kind==='latest'){
        // Use the actual original site builder's route manifest, not a
        // reimplemented list of legacy routes.
        for(const [from,to] of Object.entries(JSON.parse(await readFile(path.join(originalSite,'legacy-redirects.json'),'utf8')))){
            if(!to.startsWith('/lume-js/'))throw Error('Build original site with --base /lume-js/');
            redirects['/'+from+'/']=to.slice('/lume-js'.length);
        }
    }
    const config={title:kind==='latest'?'Lume.js 2.7.0':'Lume.js main (unreleased)',source:'content',base,entry:prefix,
        headingIds:'github',navigation,redirects,githubSource:{repository:'sathvikc/lume-js',commit,refs:[ref],externalFiles:excluded}};
    await mkdir(destination);
    try{
        const manifest=[];
        for(const file of files){
            // Do not copy arbitrary manifest paths.
            if(!/^docs\/(?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_-]+\.md$/.test(file)||file.split('/').some(s=>s==='..'||s==='.'||s.startsWith('.')))throw Error('Unexpected manifest source: '+file);
            const bytes=git('show',commit+':'+file), out=path.join(destination,'content',file);
            await mkdir(path.dirname(out),{recursive:true});await writeFile(out,bytes,{flag:'wx'});
            manifest.push({path:file,sha256:createHash('sha256').update(bytes).digest('hex')});
        }
        await writeFile(path.join(destination,'lume.config.mjs'),'export default '+JSON.stringify(config,null,2)+';\n',{flag:'wx'});
        await writeFile(path.join(destination,'source-manifest.json'),JSON.stringify({repository:config.githubSource.repository,commit,files:manifest},null,2)+'\n',{flag:'wx'});
        return config;
    }catch(e){await rm(destination,{recursive:true,force:true});throw e;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
    const [checkout,originalSite,dest,kind='latest',base='/']=process.argv.slice(2);
    if(!checkout||!originalSite||!dest)throw Error('Usage: node import.mjs <Lume.js checkout> <original build> <new directory> [latest|next] [base]');
    const config=await importDocs(checkout,originalSite,dest,kind,base);
    console.log('Imported',config.navigation.flatMap(s=>s.pages).length,'pages at',config.githubSource.commit);
}
