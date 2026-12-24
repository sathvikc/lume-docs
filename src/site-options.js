const segment = s => /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(s) && !s.endsWith('.');
const filePath = s => typeof s==='string' && s.split('/').every(segment);
export const routePath = s => typeof s==='string' && s.startsWith('/') && s.endsWith('/') &&
    (s==='/'||s.slice(1,-1).split('/').every(segment));
const nonempty = s => typeof s==='string' && s.trim().length>0;

export function normalizeSiteOptions(config) {
    const entry=config.entry??'/';
    if(!routePath(entry))throw Error('entry must be a directory-style local route');
    const headingIds=config.headingIds??'safe';
    if(!['safe','github'].includes(headingIds))throw Error('headingIds must be safe or github');
    const sections=config.navigation;
    const pageOptions=new Map();
    if(sections!==undefined){
        if(!Array.isArray(sections)||!sections.length)throw Error('navigation requires nonempty sections');
        for(const [group,section] of sections.entries()){
            if(!section||!nonempty(section.title)||!Array.isArray(section.pages)||!section.pages.length)throw Error('Invalid navigation section');
            for(const page of section.pages){
                if(!page||!filePath(page.file)||!page.file.toLowerCase().endsWith('.md')||!routePath(page.route)||!nonempty(page.title)||pageOptions.has(page.file))throw Error('Invalid or duplicate navigation page');
                pageOptions.set(page.file,{route:page.route,title:page.title,section:section.title,rank:pageOptions.size,group});
            }
        }
    }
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
    return {entry,headingIds,pageOptions,redirects,unavailableLinks};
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
