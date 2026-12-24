// Opt-in integration of the same two exact reviewed demos. No active child
// file is produced, and the ordinary landing importer is unchanged.
import {readFile,writeFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {importWithLanding} from './import-landing.mjs';
import {preparePinnedDemos,revision} from './prove-runnable.mjs';

const hash=s=>createHash('sha256').update(s).digest('hex');
function onlyMatch(text,regex){
    const found=[...text.matchAll(regex)];
    if(found.length!==1)throw Error('Unexpected pinned demo document shape');
    return found[0][1];
}

export async function importWithRunnable(checkout,originalSite,destination,base='/'){
    const config=await importWithLanding(checkout,originalSite,destination,base);
    try{
        const cataloguePath=path.join(destination,'content/examples/index.md');
        let catalogue=await readFile(cataloguePath,'utf8');
        const originalCatalogueSha256=hash(catalogue);
        const collection=config.collections.find(c=>c.label==='Examples');
        const pages=collection.navigation[0].pages;
        const evidence=[];
        for(const demo of await preparePinnedDemos(checkout)){
            const {slug,title,html,css,script,license,inputs}=demo;
            const inlineStyle=onlyMatch(html,/<style>([\s\S]*?)<\/style>/g);
            const body=onlyMatch(html,/<body>([\s\S]*?)<\/body>/g);
            const markup=onlyMatch(body,/^([\s\S]*?)<script type="module" src="\.\/main\.js"><\/script>\s*$/g);
            const trustedDemo={title:title+' interactive example',markup:markup+'\n<!--\n'+license+'\n-->',stylesheet:css+'\n'+inlineStyle,script};
            const route='/examples/'+slug+'/',file=slug+'.md';
            const original='[Run original demo: '+title+'](https://sathvikc.github.io/lume-js/examples/'+slug+'/)';
            if(catalogue.split(original).length!==2)throw Error('Pinned catalogue row not found: '+slug);
            catalogue=catalogue.replace(original,'[Run pinned demo: '+title+']('+route+') · '+original);
            const downloads='/examples/_downloads/landing-downloads/examples/'+slug+'/';
            const md=['---',JSON.stringify({layout:'home',title,description:'Interactive example pinned to Lume.js '+revision.slice(0,7)}),'---','',
                '[Return to example catalogue](/examples/)','','This demo runs in an isolated temporary frame using the pinned Lume.js source. Try sample values only. If JavaScript is disabled, the preview is static and the source links still work.','',
                '[Download HTML]('+downloads+'index.html/source.txt) · [Download JavaScript]('+downloads+'main.js/source.txt) · [Download shared CSS](/examples/_downloads/landing-downloads/examples/examples.css/source.txt)','',''].join('\n');
            await writeFile(path.join(destination,'content/examples',file),md,{flag:'wx'});
            pages.push({file,route,trustedDemo});
            evidence.push({slug,route,inputs,scriptSha256:hash(script),sourcePageSha256:hash(md)});
        }
        catalogue=catalogue.replace('this catalogue does not run or embed them.','the two local pinned previews are optional.');
        await writeFile(cataloguePath,catalogue);
        const landingPath=path.join(destination,'landing-source.json');
        const landing=JSON.parse(await readFile(landingPath,'utf8'));
        landing.pages.find(p=>p.path==='content/examples/index.md').sha256=hash(catalogue);
        await writeFile(landingPath,JSON.stringify(landing,null,2)+'\n');
        await writeFile(path.join(destination,'runnable-source.json'),JSON.stringify({revision,originalCatalogueSha256,demos:evidence},null,2)+'\n',{flag:'wx'});
        await writeFile(path.join(destination,'lume.config.mjs'),'export default '+JSON.stringify(config,null,2)+';\n');
        return config;
    }catch(error){await rm(destination,{recursive:true,force:true});throw error;}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
    const [checkout,originalSite,destination,base='/']=process.argv.slice(2);
    if(!checkout||!originalSite||!destination)throw Error('Usage: node import-runnable.mjs <Lume.js checkout> <original build> <new directory> [base]');
    await importWithRunnable(checkout,originalSite,destination,base);
    console.log('Imported docs plus two pinned runnable examples.');
}
