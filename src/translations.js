import {routePath} from './site-options.js';
import {linkLanguageAlternates} from './discovery.js';

// A site-level list of equivalent page routes. The same route cannot belong
// to two groups. No filename, version label or locale prefix implies a match.
export function normalizeTranslations(value){
    if(value===undefined)return undefined;
    if(!Array.isArray(value)||!value.length)throw Error('translations requires a nonempty list of page route groups');
    const seen=new Set();
    return Array.from(value,group=>{
        if(!Array.isArray(group)||group.length<2)throw Error('Each translations group requires at least two page routes');
        return Array.from(group,route=>{
            if(!routePath(route))throw Error('translations must use local directory-style page routes');
            if(seen.has(route))throw Error('Duplicate translations route: '+route);
            seen.add(route);return route;
        });
    });
}

// Run after collection discovery and ownership checks, before any output.
// Missing/redirect/search routes cannot become language alternatives.
export function linkTranslations(groups,collections){
    if(groups===undefined)return;
    const pages=new Map(collections.flatMap(({c,pages})=>pages.map(page=>[page.route,{c,page}])));
    for(const routes of groups){
        const locales=new Set();
        const members=routes.map(route=>{
            const member=pages.get(route);
            if(!member)throw Error('translations page route not found: '+route);
            if(locales.has(member.c.lang))throw Error('translations group repeats language: '+member.c.lang);
            locales.add(member.c.lang);
            return member;
        });
        const links=members.map(({c,page})=>({url:page.route,text:c.label,lang:c.lang,dir:c.dir??'ltr'}));
        for(const {page} of members)page.translations=links;
        linkLanguageAlternates(members);
    }
}

// Keep two or three choices directly visible; longer lists use a disclosure.
export const compactLanguageLinks=links=>(links?.length??0)>=4;
