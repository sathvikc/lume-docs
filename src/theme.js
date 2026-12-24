import { readFile,lstat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const keys=new Set(['brand','logo','css','links','announcement','footer','toc','pager','sourceLink']);
function validate(theme){
    if(theme===undefined)return {};
    if(theme===null||typeof theme!=='object'||Array.isArray(theme))throw Error('theme must be an object');
    for(const key of Object.keys(theme))if(!keys.has(key))throw Error('Unknown theme option: '+key);
    return theme;
}
// Site defaults apply to every collection; a collection explicitly replaces
// individual values. CSS layers on top of the site styles.
export function mergeTheme(site,collection){
    const a=validate(site),b=validate(collection);
    if(b.css===undefined)return {...a,...b};
    const list=value=>value===undefined?[]:Array.isArray(value)?value:[value];
    return {...a,...b,css:[...list(a.css),...list(b.css)]};
}
export async function prepareTheme(input,{root,outDir,safePath,contains}){
    const theme=validate(input);
    for(const key of ['brand','announcement','footer'])if(theme[key]!==undefined&&typeof theme[key]!=='string')throw Error('theme.'+key+' must be text');
    if(theme.brand!==undefined&&!theme.brand.trim())throw Error('theme.brand must be nonempty text');
    for(const key of ['toc','pager','sourceLink'])if(theme[key]!==undefined&&typeof theme[key]!=='boolean')throw Error('theme.'+key+' must be true or false');
    const asset=async(name,extension)=>{
        if(typeof name!=='string'||!extension.test(name))throw Error('Invalid theme asset: '+name);
        const full=await safePath(root,name);
        if(contains(outDir,full)||!((await lstat(full)).isFile()))throw Error('Theme asset must be a project file outside the output: '+name);
        const bytes=await readFile(full);
        return {bytes,route:'/_lume/custom-'+createHash('sha256').update(bytes).digest('hex')+path.extname(name).toLowerCase()};
    };
    const styles=theme.css===undefined?[]:Array.isArray(theme.css)?theme.css:[theme.css];
    const css=await Promise.all(styles.map(name=>asset(name,/\.css$/i)));
    const logo=theme.logo===undefined||theme.logo===false?null:await asset(theme.logo,/\.(png|jpe?g|gif|webp|avif|ico)$/i);
    if(theme.links!==undefined&&!Array.isArray(theme.links))throw Error('theme.links must be an array');
    const links=(theme.links??[]).map(link=>{
        if(!link||typeof link.text!=='string'||!link.text.trim()||typeof link.href!=='string'||/[\\\u0000-\u0020]/.test(link.href))throw Error('Each theme link needs text and a safe href');
        const url=link.href;
        if(/^\/(?:[A-Za-z0-9_][A-Za-z0-9_.-]*\/)*$/.test(url)&&!url.split('/').some(s=>s.endsWith('.')))return {text:link.text,url};
        if(!/^https?:\/\/[^/?#]/i.test(url))throw Error('Theme link must be a site route or absolute HTTP(S) URL: '+url);
        const parsed=new URL(url);
        if(!['http:','https:'].includes(parsed.protocol)||!parsed.hostname||parsed.username||parsed.password)throw Error('Unsafe theme link: '+url);
        return {text:link.text,url:parsed.href};
    });
    return {brand:theme.brand,logo,css,links,announcement:theme.announcement,footer:theme.footer,
        toc:theme.toc??true,pager:theme.pager??true,sourceLink:theme.sourceLink??true};
}
