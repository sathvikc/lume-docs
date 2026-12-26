import {routePath} from './site-options.js';

// Both explicit correspondence features use exact generated page routes,
// never source paths, titles, redirect targets or external URLs.
export function normalizeRouteGroups(value,option){
    if(value===undefined)return undefined;
    if(!Array.isArray(value)||!value.length)throw Error(option+' requires a nonempty list of page route groups');
    const seen=new Set();
    return Array.from(value,group=>{
        if(!Array.isArray(group)||group.length<2)throw Error('Each '+option+' group requires at least two page routes');
        return Array.from(group,route=>{
            if(!routePath(route))throw Error(option+' must use local directory-style page routes');
            if(seen.has(route))throw Error('Duplicate '+option+' route: '+route);
            seen.add(route);return route;
        });
    });
}
export const pageRouteIndex=collections=>new Map(collections.flatMap(({c,pages})=>pages.map(page=>[page.route,{c,page}])));
