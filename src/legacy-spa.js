import {createHash} from 'node:crypto';
import {escapeHtml} from '../vendor/ssr/src/core/utils.js';
import {renderDocument} from '../vendor/ssr/src/core/render.js';
import {localizedDocument} from './language.js';
import {entryLocale,messageText,messageAttribute} from './messages.js';

// This pure resolver also runs in the two generated browser entry points.
// A URL can only select an entry from the build's validated route table.
export function legacyDestination({pathname,search,hash},base,pages,aliases){
    if(!pathname.startsWith(base)||[pathname,search,hash].some(s=>s.length>4096))return null;
    let raw, incoming='';
    if(hash.startsWith('#/'))raw=hash.slice(1);
    else{
        const values=new URLSearchParams(search).getAll('_r');
        if(values.length){
            if(values.length!==1||!values[0])return null;
            raw=values[0].startsWith('/')?values[0]:'/'+values[0];
            incoming=hash;
        }else if(pathname!==base&&pathname!==base+'404.html'){
            raw='/'+pathname.slice(base.length);
            incoming=hash;
        }else return null;
    }
    const hashAt=raw.indexOf('#');
    const fragment=hashAt<0?incoming:raw.slice(hashAt);
    const encoded=raw.slice(0,hashAt<0?undefined:hashAt).split('?')[0];
    if(/%2f|%5c/i.test(encoded))return null;
    let route;
    try{
        route=decodeURIComponent(encoded);
        if(/[\u0000-\u001f\u007f]/.test(decodeURIComponent(fragment)))return null;
    }catch{return null;}
    if(route!=='/'){
        if(!route.startsWith('/'))return null;
        const parts=route.slice(1).replace(/\/$/,'').split('/');
        if(parts.some(s=>!/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(s)||s.endsWith('.')))return null;
        route='/'+parts.join('/')+'/';
    }
    const aliasMap=new Map(aliases), pageMap=new Map(pages);
    // Prefer the full route; only an explicit two-segment alias can supply
    // the old SPA's stale child-path fallback. Never guess other routes.
    let target=aliasMap.get(route)??pageMap.get(route);
    if(!target){
        const parts=route.slice(1,-1).split('/');
        if(parts.length>2)target=aliasMap.get('/'+parts.slice(0,2).join('/')+'/');
    }
    if(!target)return null;
    if(!target.includes('#'))target+=fragment;
    return target===pathname+hash&&!search?null:target;
}

export function prepareLegacySpa(c,routes,redirects,reserve){
    if(!c.legacySpa)return undefined;
    const hasHome=routes.has('/');
    if(!hasHome)reserve('index.html');
    const pages=[...routes.keys()].sort().map(route=>[route,c.base.slice(0,-1)+route]);
    const aliases=[...redirects].sort(([a],[b])=>a<b?-1:a>b?1:0);
    const json=value=>JSON.stringify(value).replace(/</g,'\\u003c');
    const script=`(()=>{const go=()=>{const target=(${legacyDestination.toString()})(location,${json(c.base)},${json(pages)},${json(aliases)});if(target)location.replace(target);};addEventListener('hashchange',go);go();})();`;
    if(Buffer.byteLength(script)>1024*1024)throw Error('legacySpa exceeds 1 MiB; split the site or disable legacySpa');
    return {hasHome,script};
}

export function legacyFallback(c,script,{missing=false}={}){
    const locale=entryLocale(c),headingKey=missing?'pageNotFound':'documentation',heading=messageText(locale,headingKey),backKey=missing?'back':'browse';
    const attr=key=>locale.messages===undefined?'':messageAttribute(locale,key),shell=locale.messages===undefined?renderDocument:parts=>localizedDocument(locale,parts);
    const hash=createHash('sha256').update(script).digest('base64');
    return shell({
        head:`<title>${heading}</title><meta name="robots" content="noindex"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; base-uri 'none'; form-action 'none'"><script>${script}</script>`,
        body:`<main><h1${attr(headingKey)}>${heading}</h1><p><a${attr(backKey)} href="${escapeHtml(c.base.slice(0,-1)+c.entry)}">${messageText(locale,backKey)}</a></p></main>`
    });
}
