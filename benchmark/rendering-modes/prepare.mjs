// Copy frozen sources. SSG and request-time instances have distinct source
// folders; only the SSG instance ever receives static build output.
import assert from 'node:assert/strict';
import {cp,mkdir,readFile,writeFile,symlink} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const [historicalRoot,historicalSub,localeRoot,localeSub,own,installed,work]=process.argv.slice(2).map(p=>path.resolve(p));
await mkdir(work);
const cases=[];
for(const [name,base,source,mode] of [
    ['root-historical','/',historicalRoot,'historical'],['sub-historical','/lume-js/',historicalSub,'historical'],
    ['root-locales','/',localeRoot,'locales'],['sub-locales','/lume-js/',localeSub,'locales'],
    ['root-own','/',own,'own'],['sub-own','/lume-docs/',own,'own']
]){
    const project=path.join(work,name);await mkdir(project);
    for(const kind of ['ssg','ssr']){
        const dest=path.join(project,kind);await mkdir(dest);
        if(mode==='own'){
            for(const file of ['content','site','vendor/lume-js'])await cp(path.join(source,file),path.join(dest,file),{recursive:true});
            const raw=await readFile(path.join(source,'lume.config.mjs'),'utf8');
            await writeFile(path.join(dest,'lume.config.mjs'),raw.replace("process.env.LUME_DOCS_BASE ?? '/'",JSON.stringify(base)).replace('process.env.LUME_DOCS_SITE_URL',JSON.stringify('https://docs.example.invalid'+base)));
            await symlink(path.resolve(installed,'..'),path.join(dest,'node_modules'));
        }else{
            const config=structuredClone((await import(pathToFileURL(path.join(source,'lume.config.mjs')))).default);
            config.siteUrl='https://docs.example.invalid'+base;config.sitemap=true;
            if(mode==='historical'){
                config.search=true;
                config.collections[0].search='body';config.collections[2].search='body-words';
                config.collections[2].theme={...config.collections[2].theme,copyCode:true};
            }else{
                config.translations=[['/ja/','/ar/']];
                const ar=config.collections.find(c=>c.lang==='ar');ar.theme={...ar.theme,copyCode:true};
            }
            for(const c of config.collections)await cp(path.join(source,c.source),path.join(dest,c.source),{recursive:true});
            await writeFile(path.join(dest,'lume.config.mjs'),'export default '+JSON.stringify(config,null,2)+';\n');
        }
    }
    const cli=path.join(installed,'src/cli.js'),ssg=path.join(project,'ssg');
    const start=performance.now();
    const r=spawnSync(process.execPath,[cli,'build'],{cwd:ssg,encoding:'utf8',timeout:180000});
    assert.equal(r.status,0,r.stderr+r.stdout);
    cases.push({name,base,mode,buildMs:performance.now()-start,report:r.stdout.trim(),warnings:r.stderr.trim()});
    console.error(name,r.stdout.trim());
}
await writeFile(path.join(work,'cases.json'),JSON.stringify(cases,null,2)+'\n');
