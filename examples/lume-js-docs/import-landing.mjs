// Static home and example catalogue for the same immutable Lume.js site.
// The only active script remains the existing optional legacy route resolver.
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {importWithChangelog} from './import-changelog.mjs';
import {snapshots} from './import.mjs';
import {demos} from './import-examples.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const live='https://sathvikc.github.io/lume-js/examples/';
const groups=[['apps','Small apps','small-apps'],['patterns','Binding patterns','binding-patterns'],
    ['performance','Performance','performance'],['tools','Plugins and debugging','plugins-and-debugging']];
const markdownText=text=>text.replace(/[\\`*_{}[\]<>#|]/g,'\\$&');
const fence=(language,source)=>{
    if(source.includes('```'))throw Error('Unexpected fence in pinned snippet');
    return '```'+language+'\n'+source.trim()+'\n```';
};

function catalogueRows(source){
    // Parse only the pinned literal data declaration, never run upstream JS.
    const body=/export const EXAMPLES = \[([\s\S]*?)\];/.exec(source)?.[1];
    if(!body)throw Error('Missing pinned examples declaration');
    const rows=[...body.matchAll(/\{\s*slug: '([a-z-]+)',\s*group: '([a-z]+)',\s*title: '([^'\n]+)',\s*description: '([^'\n]+)',\s*uses: \[([^\]]+)\],\s*\}/g)].map(m=>{
        const uses=m[5].split(', ').map(value=>{
            const name=/^'([A-Za-z][A-Za-z0-9]*)'$/.exec(value)?.[1];
            if(!name)throw Error('Unexpected pinned example API name');
            return name;
        });
        return {slug:m[1],group:m[2],title:m[3],description:m[4],uses};
    });
    if(rows.length!==demos.length||new Set(rows.map(r=>r.slug)).size!==rows.length||
        rows.some(r=>!groups.some(([g,title])=>g===r.group&&demos.some(([slug,name,group])=>slug===r.slug&&name===r.title&&group===title))))
        throw Error('Unexpected pinned example catalogue');
    return groups.flatMap(([group])=>rows.filter(r=>r.group===group));
}

function homeMarkdown(git,metrics){
    const s=metrics.sizes, floor=metrics.browserFloor;
    if(metrics.version!=='2.7.0'||['state','index','handlers','addons','global'].some(key=>!/^\d+\.\d+$/.test(s[key]))||
        ['chrome','firefox','safari','edge'].some(key=>!/^\d+(?:\.\d+)?\+$/.test(floor[key])))throw Error('Unexpected pinned metrics');
    const metadata={layout:'home',title:'Reactive state for plain HTML',
        description:'Lume.js binds a JavaScript object to HTML through data-* attributes. No template language, no build step.',
        hero:{tagline:"Lume.js keeps a JavaScript object and your HTML in sync. Point elements at the object's keys with data-* attributes, and when a key changes, the elements that use it update. No template language, no compile step.",
            actions:[{text:'Get started',link:'/docs/guides/quick-start/'},{text:'Build a todo app',link:'/docs/tutorials/build-todo-app/'}]}};
    // JSON is a valid YAML mapping; metadata is data, not markup.
    return ['---',JSON.stringify(metadata),'---','',
        '## Install','',fence('bash','npm install lume-js'),'',
        fence('js',"import { state, bindDom } from 'https://cdn.jsdelivr.net/npm/lume-js@"+metrics.version+"/dist/index.min.mjs';"),'',
        '## A small example','',
        'The original home page runs this counter. Here the complete source is shown as text, not executed. [Browse the examples](/examples/) for links to the live originals.','',
        fence('js',git('site/client/demo/hello-counter.js').toString('utf8')),'',
        fence('html',git('site/client/demo/hello-counter.html').toString('utf8')),'',
        'Everything here comes from `lume-js` itself. `bindDom()` ties the input to `name` in both directions and fills each `data-bind`. `effect()` runs again whenever `count` changes. The buttons use plain `addEventListener`; if you prefer attributes, the optional `lume-js/handlers` adds `data-onclick`.','',
        '## Beyond the browser','',
        "The state and effects don't need a page. The same code runs in Node, so a script or a command-line tool can keep its progress in a store and react when it changes.",'',
        fence('js',git('site/snippets/node-progress.js').toString('utf8')),'',
        'Expected output:','',fence('text','Copied 0 of 3 files\nCopied 1 of 3 files\nCopied 2 of 3 files\nCopied 3 of 3 files'),'',
        'For the store alone, import `lume-js/state`: it has no DOM code. [Using the core outside the browser](/docs/guides/universal-core/) covers Node, workers and command-line tools.','',
        '## What you get','',
        '### Plain HTML','','Bindings are `data-*` attributes, so the page stays valid HTML that any server, CMS or template can produce.','',
        '### No build step','','Import it from a CDN as an ES module or load one classic script. Install it from npm when you use a bundler.','',
        '### A small core','','`lume-js/state` is '+s.state+' KB gzipped. With DOM binding, `lume-js` is '+s.index+' KB.','',
        '### Runs outside the browser','','`lume-js/state` has no DOM code, so the same store works in Node and in workers.','',
        '### Extras when you need them','','`computed`, `watch`, `repeat` and `persist` are in `lume-js/addons`. More attributes are in `lume-js/handlers`.','',
        '### Text, not markup','','`data-bind` writes values with `textContent`, so a string a user typed is shown as text, never parsed as HTML.','',
        '## Import only what you use','',
        "Sizes are for Lume.js "+metrics.version+", minified and gzipped. Each figure is that file on its own, including the core it needs, so the figures don't add up: with a bundler the core is included once.",'',
        '| Import | Contains | Size |','| --- | --- | --- |',
        '| `lume-js/state` | state(), batch(). No DOM code, so it also runs outside the browser. | '+s.state+' KB |',
        '| `lume-js` | Everything in lume-js/state, plus bindDom() and effect(). | '+s.index+' KB |',
        '| `lume-js/handlers` | Extra data-* attributes: show, classToggle, stringAttr, boolAttr, ariaAttr, className, on, htmlAttrs. | '+s.handlers+' KB |',
        '| `lume-js/addons` | computed, watch, repeat, persist, hydrateState, createCleanupGroup, withPlugins, createDebugPlugin, isReactive. | '+s.addons+' KB |',
        '| `dist/lume.global.js` | All of the above in one classic script that sets window.Lume. | '+s.global+' KB |','',
        'No runtime dependencies. The code is written for Chrome '+floor.chrome+', Firefox '+floor.firefox+', Safari '+floor.safari+' and Edge '+floor.edge+'. Type declarations ship with the package.','',
        'Lume.js is released under the [MIT License](https://github.com/sathvikc/lume-js/blob/'+snapshots.next.commit+'/LICENSE). Latest pinned release: [2.7.0](/docs/).',''
    ].join('\n');
}

export async function importWithLanding(checkout,originalSite,destination,base='/'){
    const config=await importWithChangelog(checkout,originalSite,destination,base);
    try{
        const commit=snapshots.next.commit,release=snapshots.latest.commit;
        const git=(file,ref=commit)=>execFileSync('git',['-C',checkout,'show',ref+':'+file],{maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']});
        const write=async(file,bytes)=>{const out=path.join(destination,file);await mkdir(path.dirname(out),{recursive:true});await writeFile(out,bytes,{flag:'wx'});};
        const metrics=JSON.parse(git('docs/metrics.json',release));
        const home=homeMarkdown(git,metrics);
        const rows=catalogueRows(git('site/examples.js').toString('utf8'));
        const files=[],downloads=[];
        const copy=async(file)=>{
            const bytes=git(file),source='landing-downloads/'+file;
            await write(source,bytes);
            downloads.push(source);
            files.push({path:file,source,sha256:hash(bytes),route:'/examples/_downloads/'+source+'/source.txt'});
            return files.at(-1).route;
        };
        const css=await copy('examples/examples.css');
        const catalogue=['---',JSON.stringify({layout:'home',title:'Examples',description:'Read the pinned Lume.js example source.'}),'---','',
            'Browse the original demos by topic. Live links open the existing public Lume.js site and may change; this catalogue does not run or embed them. Source downloads are pinned text files, not standalone HTML applications.','',
            '[Download shared CSS]('+css+')',''];
        for(const [group,title] of groups){
            catalogue.push('## '+title,'');
            for(const row of rows.filter(r=>r.group===group)){
                const html=await copy('examples/'+row.slug+'/index.html'),js=await copy('examples/'+row.slug+'/main.js');
                catalogue.push('### '+markdownText(row.title),'',markdownText(row.description),'',
                    'Uses: '+row.uses.map(s=>'`'+s+'`').join(', '),'',
                    '[Run original demo: '+markdownText(row.title)+']('+live+row.slug+'/) · [Download HTML: '+markdownText(row.title)+']('+html+') · [Download JavaScript: '+markdownText(row.title)+']('+js+')','');
            }
        }
        const examples=catalogue.join('\n');
        await write('content/home/index.md',home);
        await write('content/examples/index.md',examples);
        const shared={versioned:false,frontmatter:true,search:false,theme:{toc:false,pager:false,sourceLink:false}};
        config.collections.push({...shared,label:'Home',source:'content/home',entry:'/',
            navigation:[{title:'Home',pages:[{file:'index.md',route:'/',headingOverrides:{'a-small-example':'demo-heading','beyond-the-browser':'node-heading','what-you-get':'features-heading','import-only-what-you-use':'sizes-heading'}}]}]});
        config.collections.push({...shared,label:'Examples',source:'content/examples',entry:'/examples/',downloads,
            navigation:[{title:'Examples',pages:[{file:'index.md',route:'/examples/',headingOverrides:Object.fromEntries(groups.map(([key,,id])=>[id,'examples-'+key]))}]}]});
        config.theme.links=[{text:'Home',href:'/'},...config.theme.links,{text:'Examples',href:'/examples/'},{text:'GitHub',href:'https://github.com/sathvikc/lume-js'}];
        await write('landing-source.json',JSON.stringify({repository:'sathvikc/lume-js',commit,release,
            sources:['site/build.js','site/templates/pages.js','site/examples.js','site/client/demo/hello-counter.js','site/client/demo/hello-counter.html','site/snippets/node-progress.js'].map(file=>({path:file,commit,sha256:hash(git(file))})).concat({path:'docs/metrics.json',commit:release,sha256:hash(git('docs/metrics.json',release))}),
            pages:[{path:'content/home/index.md',sha256:hash(home)},{path:'content/examples/index.md',sha256:hash(examples)}],rows,downloads:files},null,2)+'\n');
        await writeFile(path.join(destination,'lume.config.mjs'),'export default '+JSON.stringify(config,null,2)+';\n');
        return config;
    }catch(error){await rm(destination,{recursive:true,force:true});throw error;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
    const [checkout,originalSite,dest,base='/']=process.argv.slice(2);
    if(!checkout||!originalSite||!dest)throw Error('Usage: node import-landing.mjs <Lume.js checkout> <original build> <new directory> [base]');
    await importWithLanding(checkout,originalSite,dest,base);
    console.log('Imported the pinned docs, release notes, home and source-only example catalogue.');
}
