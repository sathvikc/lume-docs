// Add the original pinned site's version catalogue to its complete docs corpus.
// Keep the existing ten version snapshots unchanged.
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {importAll,versions} from './import-all.mjs';
import {snapshots} from './import.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');

export async function importWithVersions(checkout,originalSite,destination,base='/',{selectedVersions=versions,siteCommit=snapshots.next.commit}={}){
    const config=await importAll(checkout,originalSite,destination,base,selectedVersions);
    try{
        const git=(...args)=>execFileSync('git',['-C',checkout,...args],{maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']});
        const rows=selectedVersions.map((v,i)=>{
            const isNext=v.id==='next', isLatest=v.id==='latest';
            const minor=v.ref.slice(1).split('.').slice(0,2).join('.');
            const date=isNext?'Unreleased':git('log','-1','--format=%cs',v.commit).toString().trim();
            if(!isNext&&(!/^v\d+\.\d+\.\d+$/.test(v.ref)||!/^\d{4}-\d{2}-\d{2}$/.test(date)))throw Error('Unexpected pinned version metadata');
            if(config.collections[i].entry!==v.prefix)throw Error('Unexpected version entry');
            return {version:isNext?'main':v.ref.slice(1)+(isLatest?' (latest)':''),released:date,
                docsLabel:isNext?'Unreleased docs':minor+' docs',docs:v.prefix,
                releaseLabel:isNext?'':v.ref,release:isNext?'':'https://github.com/sathvikc/lume-js/releases/tag/'+v.ref,
                commit:v.commit};
        });
        const markdown=[
            '# Documentation versions','',
            "The docs for each minor release are kept as they shipped. Patch releases share their minor version's docs.",'',
            '| Version | Released | Docs | Release notes |','| --- | --- | --- | --- |',
            ...rows.map(r=>'| '+r.version+' | '+r.released+' | ['+r.docsLabel+']('+r.docs+') | '+(r.release?'['+r.releaseLabel+']('+r.release+')':'')+' |'),''
        ].join('\n');
        const source='content/versions';
        await mkdir(path.join(destination,source));
        await writeFile(path.join(destination,source,'index.md'),markdown,{flag:'wx'});
        const provenanceFiles=['site/build.js','site/lib/versions.js','site/templates/pages.js'].map(file=>({
            path:file,sha256:hash(git('show',siteCommit+':'+file))
        }));
        await writeFile(path.join(destination,'versions-catalogue.json'),JSON.stringify({
            repository:'sathvikc/lume-js',commit:siteCommit,
            sources:provenanceFiles,rows,generatedMarkdown:{path:source+'/index.md',sha256:hash(markdown)}
        },null,2)+'\n',{flag:'wx'});
        config.collections.push({label:'Site pages',source,entry:'/versions/',versioned:false,search:false,
            theme:{toc:false,pager:false,sourceLink:false}});
        config.theme={links:[{text:'Documentation',href:'/docs/'},{text:'Versions',href:'/versions/'}]};
        await writeFile(path.join(destination,'lume.config.mjs'),'export default '+JSON.stringify(config,null,2)+';\n');
        return config;
    }catch(error){await rm(destination,{recursive:true,force:true});throw error;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
    const [checkout,originalSite,dest,base='/']=process.argv.slice(2);
    if(!checkout||!originalSite||!dest)throw Error('Usage: node import-versions.mjs <Lume.js checkout> <original build> <new directory> [base]');
    const cfg=await importWithVersions(checkout,originalSite,dest,base);
    console.log('Imported',cfg.collections.length-1,'pinned documentation versions plus the version catalogue.');
}
