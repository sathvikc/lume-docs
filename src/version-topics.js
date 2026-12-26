import {normalizeRouteGroups,pageRouteIndex} from './page-correspondence.js';

export const normalizeVersionTopics=value=>normalizeRouteGroups(value,'versionTopics');

// Correspondence is explicit and reciprocal. Archived/noindex pages are
// ordinary versioned pages; site-wide non-versioned collections are not.
export function linkVersionTopics(groups,collections){
    if(groups===undefined)return;
    const pages=pageRouteIndex(collections);
    for(const routes of groups){
        const topic=new Map();let language;
        for(const route of routes){
            const member=pages.get(route);
            if(!member)throw Error('versionTopics page route not found: '+route);
            if(member.c.versioned===false)throw Error('versionTopics requires a versioned collection: '+route);
            if(topic.has(member.c))throw Error('versionTopics group repeats collection: '+member.c.label);
            if(language!==undefined&&language!==member.c.lang)throw Error('versionTopics group must use one language: '+route);
            language=member.c.lang;
            topic.set(member.c,member.page);
        }
        for(const page of topic.values())page.versionTopic=topic;
    }
}
export function equivalentVersionPage(page,group){
    // The group is authoritative for its members. If a version has no
    // member, use its introduction rather than guessing a reused filename.
    if(page.versionTopic)return page.versionTopic.get(group.c);
    const equivalent=group.sourceMap.get('/'+page.file);
    // An ungrouped page must not silently claim an explicitly mapped topic.
    return equivalent?.versionTopic?undefined:equivalent;
}
