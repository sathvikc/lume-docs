// Optional mapping from a selected Markdown corpus to its pinned GitHub source.
// Only explicitly listed omitted paths may resolve outside the generated site.
import {routePath} from './site-options.js';

const safeSegment = s => /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(s) && !s.endsWith('.');
const safePath = p => typeof p==='string' && p.split('/').every(safeSegment);

export function normalizeGithubSource(value) {
    if(value===undefined)return undefined;
    if(!value||typeof value.repository!=='string'||typeof value.commit!=='string'||!/^[-\w.]+\/[-\w.]+$/.test(value.repository)||!value.repository.split('/').every(safeSegment)
        ||!/^([0-9a-f]{40})$/.test(value.commit))throw new Error('githubSource requires owner/repo and a full commit SHA');
    const refs=value.refs??[], externalFiles=value.externalFiles??[];
    if(!Array.isArray(refs)||!refs.every(safePath)||!Array.isArray(externalFiles)||!externalFiles.every(safePath))
        throw new Error('githubSource refs and externalFiles must be safe paths');
    const localRoutes=value.localRoutes===undefined?{}:value.localRoutes;
    if(!localRoutes||typeof localRoutes!=='object'||Array.isArray(localRoutes))throw Error('githubSource localRoutes requires a path-to-route mapping');
    const routeEntries=Object.entries(localRoutes);
    if(routeEntries.some(([file,route])=>!safePath(file)||!routePath(route)||externalFiles.includes(file)))
        throw Error('githubSource localRoutes must map distinct omitted files to local routes');
    const base='https://github.com/'+value.repository+'/blob/';
    return {base,commit:value.commit, refs:[...new Set([value.commit,...refs])].sort((a,b)=>b.length-a.length), externalFiles:new Set(externalFiles),localRoutes:new Map(routeEntries)};
}

export function sourceUrl(source,file,fragment='') {
    return source.base+source.commit+'/'+file.split('/').map(encodeURIComponent).join('/')+(fragment?'#'+encodeURIComponent(fragment):'');
}

// Return null for unrelated URLs, including other branches. Matching aliases
// (typically the development branch) are translated to the pinned commit.
export function githubPath(source,url) {
    if(!source||url.search||url.username||url.password)return null;
    for(const ref of source.refs){
        const prefix=source.base+ref+'/';
        if(url.href.startsWith(prefix)){
            const pathname=url.href.slice(prefix.length).split('#')[0];
            if(/%2f|%5c/i.test(pathname))throw Error('Invalid GitHub source path');
            const file=decodeURIComponent(pathname);
            if(!safePath(file))throw Error('Invalid GitHub source path');
            return '/'+file;
        }
    }
    return null;
}
