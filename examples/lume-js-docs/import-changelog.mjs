// Split the pinned working-tree changelog exactly as the original site did.
// The original 403 Markdown sources and the optional version table are unchanged.
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeSlug from 'rehype-slug';
import {visit} from 'unist-util-visit';
import {importWithVersions} from './import-versions.mjs';
import {snapshots} from './import.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const groups=[{name:'2.x releases',key:'current',route:'/changelog/'},
    {name:'2.0 pre-releases',key:'prerelease',route:'/changelog/older/'},
    {name:'1.x and earlier',key:'early',route:'/changelog/older/'}];
const textOf=n=>n.type==='text'?n.value:(n.children??[]).map(textOf).join('');
const parser=unified().use(remarkParse).use(remarkGfm).use(remarkRehype).use(rehypeSlug);
async function headings(markdown){
    const tree=await parser.run(parser.parse(markdown)), result=[];
    visit(tree,'element',node=>{
        if(/^h[1-6]$/.test(node.tagName))result.push({id:node.properties.id,depth:Number(node.tagName[1]),text:textOf(node),offset:node.position?.start.offset});
    });
    return result;
}

export async function splitReleaseNotes(source){
    // Use Markdown AST positions, not line splitting, so fenced code cannot
    // accidentally open another release. This recipe expects the pinned format.
    const all=await headings(source);
    if(all.some(h=>!Number.isInteger(h.offset))||all[0]?.depth!==1||all[0]?.text!=='Changelog')throw Error('Unexpected changelog heading structure');
    const sections=all.filter(h=>h.depth===2);
    if(!sections.length)throw Error('No changelog releases found');
    const intro=source.slice(0,sections[0].offset);
    const releases=[],other=[];
    for(const [i,h] of sections.entries()){
        const end=sections[i+1]?.offset??source.length;
        const item={heading:h,body:source.slice(h.offset,end),headings:all.filter(a=>a.offset>=h.offset&&a.offset<end)};
        if(/^\[?unreleased\]?$/i.test(h.text)){
            if(item.body.slice(item.body.indexOf('\n')+1).trim())releases.push({...item,version:'Unreleased',date:'',group:'current'});
            continue;
        }
        const match=/^\[?(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?\]?(?:\s*-\s*(\d{4}-\d{2}-\d{2}))?$/.exec(h.text);
        if(!match){other.push(item);continue;}
        const group=Number(match[1])<2?'early':match[4]?'prerelease':'current';
        releases.push({...item,version:`${match[1]}.${match[2]}.${match[3]}${match[4]??''}`,date:match[5]??'',group});
    }
    const grouped=groups.map(g=>({...g,releases:releases.filter(r=>r.group===g.key)}));
    const index=grouped.filter(g=>g.releases.length).map(g=>`**${g.name}**\n\n`+g.releases.map(r=>`- [${r.version}](${g.route}#${r.heading.id})${r.date?' '+r.date:''}`).join('\n')).join('\n\n');
    const pages=[];
    for(const [route,file,lead,selected] of [
        ['/changelog/','index.md',intro,grouped[0].releases.concat(other)],
        ['/changelog/older/','older.md','# Older releases\n\nThe 2.0 pre-releases, 1.x and 0.x. Releases from 2.0.0 on are in the [changelog](/changelog/).\n\n',grouped.slice(1).flatMap(g=>g.releases)]
    ]){
        if(!selected.length)throw Error('Expected two populated changelog pages');
        const markdown=lead+'\n'+index+'\n\n'+selected.map(x=>x.body).join('');
        const expected=selected.flatMap(x=>x.headings);
        const actual=(await headings(markdown)).slice(1);
        if(actual.length!==expected.length||actual.some((h,i)=>h.depth!==expected[i].depth||h.text!==expected[i].text))
            throw Error('Changelog heading mismatch: '+route);
        const overrides=Object.fromEntries(actual.flatMap((h,i)=>h.id===expected[i].id?[]:[[h.id,expected[i].id]]));
        pages.push({route,file,markdown,overrides,headings:expected.map(({id,depth,text})=>({id,depth,text}))});
    }
    return {pages,releases:grouped.flatMap(g=>g.releases.map(r=>({version:r.version,date:r.date,route:g.route,id:r.heading.id,group:g.key})))};
}

export async function importWithChangelog(checkout,originalSite,destination,base='/',options){
    const config=await importWithVersions(checkout,originalSite,destination,base,options);
    try{
        const git=(...args)=>execFileSync('git',['-C',checkout,...args],{maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']});
        const commit=options?.siteCommit??snapshots.next.commit, original=git('show',commit+':CHANGELOG.md');
        const {pages,releases}=await splitReleaseNotes(original.toString('utf8'));
        const source='content/changelog';
        await mkdir(path.join(destination,source));
        for(const page of pages)await writeFile(path.join(destination,source,page.file),page.markdown,{flag:'wx'});
        const sources=['CHANGELOG.md','site/build.js','site/lib/changelog.js','site/lib/markdown.js','site/templates/pages.js','site/templates/components.js'];
        await writeFile(path.join(destination,'changelog-source.json'),JSON.stringify({repository:'sathvikc/lume-js',commit,
            sources:sources.map(file=>({path:file,sha256:hash(git('show',commit+':'+file))})),releases,
            pages:pages.map(({route,file,markdown,overrides,headings})=>({route,path:source+'/'+file,sha256:hash(markdown),overrides,headings}))},null,2)+'\n',{flag:'wx'});
        // The source site links all versions to the one working-tree change log.
        // This explicit mapping does not modify any historical Markdown file.
        for(const c of config.collections)if(c.githubSource?.externalFiles.includes('CHANGELOG.md')){
            c.githubSource.externalFiles=c.githubSource.externalFiles.filter(file=>file!=='CHANGELOG.md');
            c.githubSource.localRoutes={'CHANGELOG.md':'/changelog/'};
        }
        config.collections.push({label:'Changelog',source,entry:'/changelog/',versioned:false,search:false,
            theme:{toc:false,sourceLink:false},navigation:[{title:'Release notes',pages:pages.map((p,i)=>({file:p.file,route:p.route,title:i?'Older releases':'Changelog',
                ...(Object.keys(p.overrides).length?{headingOverrides:p.overrides}:{})}))}]});
        config.theme.links.push({text:'Changelog',href:'/changelog/'});
        await writeFile(path.join(destination,'lume.config.mjs'),'export default '+JSON.stringify(config,null,2)+';\n');
        return config;
    }catch(error){await rm(destination,{recursive:true,force:true});throw error;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
    const [checkout,originalSite,dest,base='/']=process.argv.slice(2);
    if(!checkout||!originalSite||!dest)throw Error('Usage: node import-changelog.mjs <Lume.js checkout> <original build> <new directory> [base]');
    await importWithChangelog(checkout,originalSite,dest,base);
    console.log('Imported ten pinned documentation versions, catalogue and split changelog.');
}
