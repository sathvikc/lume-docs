import {markdownType} from './source-files.js';
import {normalizeTrustedDemo} from './trusted-demo.js';
const segment = s => /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(s) && !s.endsWith('.');
const filePath = s => typeof s==='string' && s.split('/').every(segment);
export const routePath = s => typeof s==='string' && s.startsWith('/') && s.endsWith('/') &&
    (s==='/'||s.slice(1,-1).split('/').every(segment));
const nonempty = s => typeof s==='string' && s.trim().length>0;
const headingId = s => typeof s==='string' && /^[A-Za-z0-9_-]+$/.test(s) && !s.startsWith('user-content-') && s!=='footnote-label';

function headingOverrides(value,mode){
    if(value===undefined)return new Map();
    if(mode!=='github'||!value||typeof value!=='object'||Array.isArray(value))throw Error('headingOverrides requires github headingIds and a mapping');
    const entries=Object.entries(value);
    if(!entries.length||entries.some(([from,to])=>!headingId(from)||!headingId(to)||from===to))throw Error('Invalid headingOverrides mapping');
    return new Map(entries);
}

// Explicit source-file mappings work with automatic navigation and either
// heading mode. Keys/values are unprefixed source slugs, not URL escapes.
const aliasSlug=s=>typeof s==='string'&&s.length<=256&&/^[\p{L}\p{M}\p{N}_-]+$/u.test(s)&&!s.startsWith('user-content-')&&s!=='footnote-label';
const reservedAlias=s=>/^(?:lume-)*content$|^(?:lume-)+label-/i.test(s);
function headingAliases(value){
    if(value===undefined)return new Map();
    const mapping=v=>v&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
    if(!mapping(value)||!Object.keys(value).length)throw Error('headingAliases requires a source-file mapping');
    const files=new Map();
    for(const [file,aliases] of Object.entries(value)){
        if(!filePath(file)||!markdownType.test(file)||!mapping(aliases)||!Object.keys(aliases).length)
            throw Error('Invalid headingAliases file mapping: '+file);
        const entries=Object.entries(aliases);
        if(entries.some(([old,current])=>!aliasSlug(old)||!aliasSlug(current)||reservedAlias(old)||old===current))
            throw Error('Invalid headingAliases mapping in '+file);
        files.set(file,new Map(entries));
    }
    return files;
}

// Only directory groups need the source inventory during normalization.
export function hasDirectoryNavigation(sections,seen=new Set(),depth=1){
    if(depth>8||!Array.isArray(sections)||seen.has(sections))return false;
    seen.add(sections);
    return sections.some(section=>section?.directory!==undefined||hasDirectoryNavigation(section?.pages,seen,depth+1));
}
const compare=(a,b)=>a<b?-1:a>b?1:0;
const folderTitle=name=>{
    const words=name.replace(/[-_]+/g,' ').trim()||name;
    return words[0].toUpperCase()+words.slice(1);
};
function directoryPages(directory,files,depth){
    if(directory!=='.'&&!filePath(directory))throw Error('Invalid navigation directory: use a source-relative folder or .');
    const prefix=directory==='.'?'':directory+'/';
    const root={pages:[],folders:new Map()};
    const matches=files.filter(file=>file.startsWith(prefix)&&markdownType.test(file));
    if(!matches.length)throw Error('Navigation directory contains no Markdown pages: '+directory);
    for(const file of matches){
        const parts=file.slice(prefix.length).split('/'),name=parts.pop();
        if(depth+parts.length>8)throw Error('Navigation groups may be at most eight levels deep');
        let current=root;
        for(const part of parts){
            if(!current.folders.has(part))current.folders.set(part,{pages:[],folders:new Map()});
            current=current.folders.get(part);
        }
        current.pages.push({name,file});
    }
    const index=name=>/^(index|readme)$/i.test(name.replace(markdownType,''))?0:1;
    function children(node){
        const pages=node.pages.sort((a,b)=>index(a.name)-index(b.name)||compare(a.name,b.name)).map(({file})=>({file}));
        const groups=[...node.folders].sort(([a],[b])=>compare(a,b))
            .map(([name,child])=>({title:folderTitle(name),pages:children(child)}));
        return [...pages,...groups];
    }
    return children(root);
}

export function normalizeSiteOptions(config,files=[]) {
    const entry=config.entry??'/';
    if(!routePath(entry))throw Error('entry must be a directory-style local route');
    const headingIds=config.headingIds??'safe';
    if(!['safe','github'].includes(headingIds))throw Error('headingIds must be safe or github');
    const sections=config.navigation;
    const pageOptions=new Map();
    const navigation=[];
    if(sections!==undefined){
        if(!Array.isArray(sections)||!sections.length)throw Error('navigation requires nonempty sections');
        const active=new Set();
        function group(section,depth){
            if(depth>8)throw Error('Navigation groups may be at most eight levels deep');
            const automatic=section?.directory!==undefined;
            if(!section||!nonempty(section.title)||(automatic?section.pages!==undefined:!Array.isArray(section.pages)||!section.pages.length)||section.file!==undefined||section.route!==undefined||section.headingOverrides!==undefined||section.headingAliases!==undefined||section.trustedDemo!==undefined||
                (section.open!==undefined&&typeof section.open!=='boolean'))throw Error('Invalid navigation section');
            if(active.has(section))throw Error('Cyclic navigation group');
            active.add(section);
            const start=pageOptions.size;
            const children=Array.from(automatic?directoryPages(section.directory,files,depth):section.pages,page=>{
                if(page&&(page.pages!==undefined||page.directory!==undefined))return group(page,depth+1);
                if(page?.headingAliases!==undefined)throw Error('headingAliases belongs in the source configuration');
                if(!page||!filePath(page.file)||!markdownType.test(page.file)||
                    (page.route!==undefined&&!routePath(page.route))||(page.title!==undefined&&!nonempty(page.title))||pageOptions.has(page.file))throw Error('Invalid or duplicate navigation page');
                pageOptions.set(page.file,{route:page.route,title:page.title,rank:pageOptions.size,headingOverrides:headingOverrides(page.headingOverrides,headingIds),trustedDemo:normalizeTrustedDemo(page.trustedDemo)});
                return {file:page.file};
            });
            active.delete(section);
            return {title:section.title,open:section.open??false,children,start,end:pageOptions.size};
        }
        for(const section of sections)navigation.push(group(section,1));
    }
    if(config.legacySpa!==undefined&&typeof config.legacySpa!=='boolean')throw Error('legacySpa must be true or false');
    const redirects=config.redirects??{};
    if(!redirects||typeof redirects!=='object'||Array.isArray(redirects))throw Error('redirects must be an object');
    for(const [from,to] of Object.entries(redirects)){
        if(!routePath(from)||typeof to!=='string'||!routePath(to.split('#')[0])||to.split('#').length>2)throw Error('Redirects must use local directory-style routes');
    }
    const unavailable=config.unavailableLinks??[];
    if(!Array.isArray(unavailable))throw Error('unavailableLinks must be an explicit array');
    const unavailableLinks=new Map();
    for(const link of unavailable){
        if(!link||!filePath(link.file)||typeof link.href!=='string'||!link.href||/^[a-z][a-z\d+.-]*:|^\/|[\\\u0000-\u0020]/i.test(link.href))
            throw Error('unavailableLinks requires a source file and relative link');
        const key=link.file+'\0'+link.href;
        if(unavailableLinks.has(key))throw Error('Duplicate unavailable link: '+link.href);
        unavailableLinks.set(key,{file:link.file,href:link.href});
    }
    return {entry,headingIds,headingAliases:headingAliases(config.headingAliases),pageOptions,navigation,redirects,legacySpa:config.legacySpa??false,unavailableLinks};
}

export function resolveRedirects(c,routes,reserve){
    const result=[];
    for(const [from,to] of Object.entries(c.redirects)){
        const [route,encoded='']=to.split('#'); const page=routes.get(route);
        let fragment;try{fragment=decodeURIComponent(encoded);}catch{throw Error('Invalid redirect fragment: '+to);}
        if(!page||fragment&&!page.ids.has(fragment))throw Error('Redirect target not found: '+to);
        reserve(from.slice(1)+'index.html');
        result.push([from,c.base.slice(0,-1)+route+(fragment?'#'+encodeURIComponent(fragment):'')]);
    }
    return result;
}
