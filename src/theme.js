import { readFile,lstat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import {normalizeLanguage} from './language.js';

const keys=new Set(['brand','logo','favicon','css','links','pageLinks','announcement','footer','toc','pager','sourceLink','copyCode','highlightCode']);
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
    for(const key of ['toc','pager','sourceLink','copyCode'])if(theme[key]!==undefined&&typeof theme[key]!=='boolean')throw Error('theme.'+key+' must be true or false');
    const asset=async(name,extension)=>{
        if(typeof name!=='string'||!extension.test(name))throw Error('Invalid theme asset: '+name);
        const full=await safePath(root,name);
        if(contains(outDir,full)||!((await lstat(full)).isFile()))throw Error('Theme asset must be a project file outside the output: '+name);
        const bytes=await readFile(full);
        return {bytes,route:'/_lume/custom-'+createHash('sha256').update(bytes).digest('hex')+path.extname(name).toLowerCase()};
    };
    const styles=theme.css===undefined?[]:Array.isArray(theme.css)?theme.css:[theme.css];
    const css=await Promise.all(styles.map(name=>asset(name,/\.css$/i)));
    const raster=/\.(png|jpe?g|gif|webp|avif|ico)$/i;
    let logo=null,darkLogo=null;
    if(theme.logo!==undefined&&theme.logo!==false){
        const pair=theme.logo;
        if(pair&&typeof pair==='object'&&!Array.isArray(pair)){
            if(Object.keys(pair).length!==2||!Object.hasOwn(pair,'light')||!Object.hasOwn(pair,'dark'))
                throw Error('theme.logo requires light and dark raster paths');
            logo=await asset(pair.light,raster);
            darkLogo=await asset(pair.dark,raster);
        }else logo=await asset(pair,raster);
    }
    const favicon=theme.favicon===undefined||theme.favicon===false?null:await asset(theme.favicon,/\.(png|ico)$/i);
    const links=normalizeLinks(theme.links===undefined?[]:theme.links,'theme.links');
    if(theme.pageLinks!==undefined&&typeof theme.pageLinks!=='function')throw Error('theme.pageLinks must be a function');
    if(theme.highlightCode!==undefined&&theme.highlightCode!==false&&typeof theme.highlightCode!=='function')throw Error('theme.highlightCode must be a function or false');
    return {highlightCode:theme.highlightCode,brand:theme.brand,logo,darkLogo,favicon,css,links,pageLinks:theme.pageLinks,announcement:theme.announcement,footer:theme.footer,
        toc:theme.toc??true,pager:theme.pager??true,sourceLink:theme.sourceLink??true,copyCode:theme.copyCode??false};
}

function normalizeLinks(links,option){
    if(!Array.isArray(links))throw Error(option+' must be an array');
    return Array.from(links,link=>{
        const text=link?.text,url=link?.href;
        if(typeof text!=='string'||!text.trim()||typeof url!=='string'||/[\\\u0000-\u0020]/.test(url))throw Error('Each theme link needs text and a safe href');
        const locale=normalizeLanguage(link.lang,link.dir),language={...(link.lang===undefined?{}:{lang:locale.lang}),...(link.dir===undefined?{}:{dir:locale.dir})};
        if(/^\/(?:[A-Za-z0-9_][A-Za-z0-9_.-]*\/)*$/.test(url)&&!url.split('/').some(s=>s.endsWith('.')))return {text,url,...language};
        if(!/^https?:\/\/[^/?#]/i.test(url))throw Error('Theme link must be a site route or absolute HTTP(S) URL: '+url);
        const parsed=new URL(url);
        if(!['http:','https:'].includes(parsed.protocol)||!parsed.hostname||parsed.username||parsed.password)throw Error('Unsafe theme link: '+url);
        return {text,url:parsed.href,...language};
    });
}

export function checkThemeTargets(links,routes){
    for(const {url} of links){
        if(url.startsWith('/')&&!routes.has(url))throw Error('Theme link does not target a page: '+url);
    }
}

// Only the snapshot crosses the config boundary. Keep normalized links on
// this build's page so rendering never calls author code a second time.
export async function preparePageLinks({c,pages},routes){
    const {pageLinks}=c.theme;
    if(!pageLinks)return;
    for(const page of pages){
        const {file,route,title}=page;
        try{
            const links=await pageLinks(Object.freeze({file,route,title,collection:c.label}));
            page.pageLinks=normalizeLinks(links,'theme.pageLinks result');
            checkThemeTargets(page.pageLinks,routes);
        }catch(error){
            throw new Error('theme.pageLinks failed for '+file+' ('+route+'): '+(error?.message??String(error)),{cause:error});
        }
    }
}
