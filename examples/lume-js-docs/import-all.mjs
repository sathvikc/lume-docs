// Import the ten version lines from the explicitly pinned Lume.js site.
// The original site's actual search index provides route and reading order.
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {snapshots} from './import.mjs';

export const versions=[
    {...snapshots.next,label:'main (unreleased)',id:'next',noindex:true},
    {...snapshots.latest,label:'2.7.0 (latest)',id:'latest',noindex:false},
    ...[
        ['2.6.2','160da14725127fdf757ca0e5f2455c372737ec59'],
        ['2.5.0','43458b8d4bd94e402fcf503829026b46f3037244'],
        ['2.4.0','4efcf413ca10828d602c1611123bc114a664471f'],
        ['2.3.1','08d48288c76d80542be4195983814bf21cc4a5c7'],
        ['2.2.1','7bca6df078e5ee9c5aa72adf80ca2b9432dc4efa'],
        ['2.1.0','76ce7107d4090f7700ba609bdc0b47066a9b0df6'],
        ['2.0.1','a67e34f3c0a7136ba0b187c3d29f064e12e06b02'],
        ['1.0.0','0efc4f4381602c0a60dce5e12380bc7c337c8530']
    ].map(([version,commit])=>({label:version,commit,ref:'v'+version,id:version.split('.').slice(0,2).join('.'),prefix:'/docs/'+version.split('.').slice(0,2).join('.')+'/',noindex:true}))
];
const safeSource=file=>/^docs\/(?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_-]+\.md$/.test(file)&&!file.split('/').some(s=>s==='.'||s==='..'||s.startsWith('.'));

export async function importAll(checkout,originalSite,destination,base='/',selectedVersions=versions){
    const git=(...args)=>execFileSync('git',['-C',checkout,...args],{maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']});
    const config={title:'Lume.js',base,entry:'/docs/',headingIds:'github',legacySpa:true,collections:[],redirects:{}};
    await mkdir(destination);
    try{
        const provenance=[];
        for(const v of selectedVersions){
            if(git('rev-parse',v.commit+'^{commit}').toString().trim()!==v.commit)throw Error('Pinned commit unavailable: '+v.commit);
            const upstream=JSON.parse(await readFile(path.join(originalSite,v.prefix,'search.json'),'utf8'));
            const paths=new Set(git('ls-tree','-r','--name-only',v.commit).toString().trim().split('\n'));
            const titles=paths.has('docs/manifest.json')?new Map(JSON.parse(git('show',v.commit+':docs/manifest.json')).sections.flatMap(s=>s.entries.map(e=>[e.path,e.title]))):new Map();
            titles.set('docs/README.md','Introduction');
            const navigation=[], files=[];
            const source='content/'+v.id;
            const externalFiles=[];
            for(const f of ['CHANGELOG.md','AGENT_GUIDE.md','llms.txt','llms-full.txt','README.md','docs/getting-started/installation.md','docs/getting-started/quick-start.md','docs/getting-started/core-concepts.md'])
                if(paths.has(f))externalFiles.push(f);
            for(const page of upstream){
                if(!page.url.startsWith('/lume-js'+v.prefix))throw Error('Unexpected original route: '+page.url);
                const slug=page.url.slice(('/lume-js'+v.prefix).length).replace(/\/$/,'');
                const file=slug?'docs/'+slug+'.md':'docs/README.md';
                if(!safeSource(file)||!paths.has(file))throw Error('Unexpected source document: '+file);
                if(navigation.at(-1)?.title!==page.section)navigation.push({title:page.section,pages:[]});
                navigation.at(-1).pages.push({file,route:page.url.slice('/lume-js'.length),title:titles.get(file)??page.title});
                const bytes=git('show',v.commit+':'+file), out=path.join(destination,source,file);
                await mkdir(path.dirname(out),{recursive:true});await writeFile(out,bytes,{flag:'wx'});
                files.push({path:file,sha256:createHash('sha256').update(bytes).digest('hex')});
            }
            const unavailableLinks=v.ref==='v1.0.0'?['installation','quick-start','core-concepts'].map(name=>({
                file:'docs/README.md',href:'getting-started/'+name+'.md'
            })):[];
            for(const link of unavailableLinks)if(paths.has('docs/'+link.href))throw Error('Historical missing link now exists: '+link.href);
            config.collections.push({label:v.label,source,entry:v.prefix,navigation,noindex:v.noindex,unavailableLinks,githubSource:{
                repository:'sathvikc/lume-js',commit:v.commit,refs:[v.ref],externalFiles
            }});
            provenance.push({label:v.label,commit:v.commit,files});
        }
        for(const [from,to] of Object.entries(JSON.parse(await readFile(path.join(originalSite,'legacy-redirects.json'),'utf8')))){
            if(!to.startsWith('/lume-js/'))throw Error('Build original site with --base /lume-js/');
            config.redirects['/'+from+'/']=to.slice('/lume-js'.length);
        }
        await writeFile(path.join(destination,'lume.config.mjs'),'export default '+JSON.stringify(config,null,2)+';\n',{flag:'wx'});
        await writeFile(path.join(destination,'source-manifest.json'),JSON.stringify({repository:'sathvikc/lume-js',collections:provenance},null,2)+'\n',{flag:'wx'});
        return config;
    }catch(e){await rm(destination,{recursive:true,force:true});throw e;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
    const [checkout,originalSite,dest,base='/']=process.argv.slice(2);
    if(!checkout||!originalSite||!dest)throw Error('Usage: node import-all.mjs <Lume.js checkout> <original build> <new directory> [base]');
    const cfg=await importAll(checkout,originalSite,dest,base);
    console.log('Imported',cfg.collections.flatMap(c=>c.navigation.flatMap(s=>s.pages)).length,'pages across',cfg.collections.length,'versions');
}
