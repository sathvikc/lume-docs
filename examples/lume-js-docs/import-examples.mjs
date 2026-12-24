// Build a readable catalog from the pinned Lume.js examples without executing
// the demos or loading remote assets. Live demos remain on their existing site.
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {snapshots} from './import.mjs';

export const commit=snapshots.next.commit;
export const demos=[
    ['todo','Todo list','Small apps'],
    ['tic-tac-toe','Tic-tac-toe','Small apps'],
    ['form-heavy','Multi-step form','Small apps'],
    ['template-list','Lists from a template','Binding patterns'],
    ['live-swap','Swapped-in HTML','Binding patterns'],
    ['handler-demo','Handlers','Binding patterns'],
    ['comprehensive','Counter, form and effects','Binding patterns'],
    ['batch','batch() under load','Performance'],
    ['repeat-playground','repeat() reordering','Performance'],
    ['plugin-demo','Plugins','Plugins and debugging'],
    ['debug-demo','Debug logging','Plugins and debugging']
];
const live='https://sathvikc.github.io/lume-js/examples/';

export async function importExamples(checkout,destination,base='/'){
    const git=(...args)=>execFileSync('git',['-C',checkout,...args],{maxBuffer:2*1024*1024});
    if(git('rev-parse',commit+'^{commit}').toString().trim()!==commit)throw Error('Pinned Lume.js source unavailable');
    const catalog=git('show',commit+':site/examples.js').toString('utf8');
    // Verify the exact list against the upstream source declaration, not
    // another hand-maintained page list. No execution of repository JS.
    const listed=[...catalog.matchAll(/slug: '([a-z-]+)'/g)].map(m=>m[1]).sort();
    if(JSON.stringify(listed)!==JSON.stringify(demos.map(([slug])=>slug).sort()))throw Error('Pinned upstream catalog differs');
    await mkdir(destination);
    try{
        const write=async(file,bytes)=>{const out=path.join(destination,file);await mkdir(path.dirname(out),{recursive:true});await writeFile(out,bytes,{flag:'wx'});};
        const groups=new Map(),downloads=[],files=[];
        const copy=async(file)=>{
            const bytes=git('show',commit+':'+file);
            await write('source/'+file,bytes);
            downloads.push('source/'+file);
            files.push({path:file,sha256:createHash('sha256').update(bytes).digest('hex')});
        };
        await copy('examples/examples.css');
        for(const [slug,title,group] of demos){
            const html='examples/'+slug+'/index.html', js='examples/'+slug+'/main.js';
            await copy(html);await copy(js);
            if(!groups.has(group))groups.set(group,[]);
            groups.get(group).push({file:slug+'.md',route:'/examples/'+slug+'/',title});
            const description=git('show',commit+':'+html).toString('utf8').match(/<header class="example-intro">[\s\S]*?<p>([\s\S]*?)<\/p>/)?.[1];
            const summary=description?.replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim()??'See the original demo for details.';
            await write('docs/'+slug+'.md',[
                '# '+title,'',summary,'',
                '[Run the original demo (current site)]('+live+slug+'/)','',
                '## Source files','',
                '- [Download HTML](/examples/_downloads/source/'+html+'/source.txt)',
                '- [Download JavaScript](/examples/_downloads/source/'+js+'/source.txt)',
                '- [Download shared CSS](/examples/_downloads/source/examples/examples.css/source.txt)','',
                '[View pinned repository source](https://github.com/sathvikc/lume-js/tree/'+commit+'/examples/'+slug+')','',
                'These are source files, not a self-contained runnable package. Use the original checkout or site for dependencies and tooling.','',
                '[All examples](/examples/)',''
            ].join('\n'));
        }
        const overview=['# Examples','','Browse the 11 original Lume.js demos. Source downloads are pinned to a commit. The live links follow the current site and may change.',''];
        for(const [title,pages] of groups){overview.push('## '+title,'',...pages.map(p=>'- ['+p.title+']('+p.route+')'),'');}
        await write('docs/index.md',overview.join('\n'));
        const config={title:'Lume.js examples',entry:'/examples/',base,downloads,search:true,navigation:[
            {title:'Examples',pages:[{file:'index.md',route:'/examples/',title:'All examples'}]},
            ...Array.from(groups,([title,pages])=>({title,pages}))
        ]};
        await write('lume.config.mjs','export default '+JSON.stringify(config,null,2)+';\n');
        await write('source-manifest.json',JSON.stringify({repository:'sathvikc/lume-js',commit,files},null,2)+'\n');
        return config;
    }catch(error){await rm(destination,{recursive:true,force:true});throw error;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
    const [checkout,destination,base='/']=process.argv.slice(2);
    if(!checkout||!destination)throw Error('Usage: node import-examples.mjs <Lume.js checkout> <new directory> [base]');
    await importExamples(checkout,destination,base);
    console.log('Imported',demos.length,'examples');
}
