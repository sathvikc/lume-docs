import { escapeHtml } from '../vendor/ssr/src/core/utils.js';

export function normalizeSiteUrl(value,base){
    if(value===undefined)return undefined;
    const match=typeof value==='string'&&/^https?:\/\/([^/?#]+)(\/[^?#]*)?$/i.exec(value);
    if(!match||/[\\\u0000-\u0020\u007f]/.test(value)||match[1].includes('@'))
        throw Error('siteUrl must be an absolute HTTP(S) URL without credentials, query or fragment');
    let url;
    try{url=new URL(value);}catch{throw Error('siteUrl must be an absolute HTTP(S) URL');}
    // Compare the literal path too: do not accept a dot segment or percent
    // escape that the URL parser happens to normalize to the configured base.
    if((match[2]??'/')!==base||url.pathname!==base||!url.hostname||url.username||url.password||url.search||url.hash)
        throw Error('siteUrl must be an HTTP(S) URL ending at base');
    return url.href;
}

// publicPath already includes the deployment base. All page and redirect
// paths are checked directory-style routes before reaching this function.
export const canonicalUrl=(siteUrl,publicPath)=>siteUrl?new URL(publicPath,siteUrl).href:publicPath;

// HTML language tags can be broader than the common search-engine hreflang
// form. Keep author-declared tags unchanged; never invent a shorter mapping.
// This is a shape check, not a live registry of supported language codes.
const alternateLanguage=lang=>/^[a-z]{2}(?:-[A-Z][a-z]{3})?(?:-[A-Z]{2})?$/.test(lang);

export function linkLanguageAlternates(members){
    const eligible=members.filter(({c})=>c.siteUrl&&!c.noindex&&alternateLanguage(c.lang));
    if(eligible.length<2)return;
    const alternates=eligible.map(({c,page})=>({lang:c.lang,url:canonicalUrl(c.siteUrl,c.base.slice(0,-1)+page.route)}));
    // Every eligible page receives the same reciprocal, self-inclusive list.
    for(const {page} of eligible)page.languageAlternates=alternates;
}

export function renderLanguageAlternates(page){
    return (page.languageAlternates??[]).map(({lang,url})=>'<link rel="alternate" hreflang="'+escapeHtml(lang)+'" href="'+escapeHtml(url)+'" />').join('');
}

export function renderSitemap(c,collections){
    const urls=collections.filter(group=>!group.c.noindex)
        .flatMap(group=>group.pages.map(page=>canonicalUrl(c.siteUrl,c.base.slice(0,-1)+page.route))).sort();
    if(!urls.length)throw Error('sitemap requires at least one indexable documentation page');
    if(urls.length>50000)throw Error('sitemap exceeds 50,000 URLs; split the site or disable sitemap');
    if(urls.some(url=>url.length>=2048))throw Error('sitemap URL must be shorter than 2,048 characters');
    const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
        urls.map(url=>'  <url><loc>'+escapeHtml(url)+'</loc></url>\n').join('')+'</urlset>\n';
    if(Buffer.byteLength(xml)>50*1024*1024)throw Error('sitemap exceeds 50 MiB; split the site or disable sitemap');
    return xml;
}
