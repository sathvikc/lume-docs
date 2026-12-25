// Local title/heading lookup. The static list is the index and fallback.
import { renderDocument } from '../vendor/ssr/src/core/render.js';
import { languageAttributes } from './language.js';
import { escapeHtml as esc } from '../vendor/ssr/src/core/utils.js';
const href=(base,route)=>base.slice(0,-1)+route;
export const searchRoute=c=>c.entry+'_search/';
export const searchAsset=mode=>mode==='body-words'?'search-body-words':mode==='body'?'search-body':'search';
// Index prose from the already sanitized article AST. Keep blocks separate:
// unrelated terms across a page are not matched together. Fenced code and
// executable/embedded content are excluded; inline code is visible prose.
const blockTags=new Set(['p','li','tr','summary','dt','dd']);
const ignoredTags=new Set(['pre','script','style','template','iframe']);
const isBlock=n=>blockTags.has(n.tagName);
const containsBlock=n=>(n.children??[]).some(c=>isBlock(c)||containsBlock(c));
const visibleText=n=>ignoredTags.has(n.tagName)?'':n.type==='text'?n.value:(n.children??[]).map(visibleText).join('');
function proseBlocks(page){
    let section='';
    const sections=new Map([[section,[]]]);
    function take(node){
        if(ignoredTags.has(node.tagName))return;
        if(/^h[1-6]$/.test(node.tagName)&&node.properties.id){
            section=node.properties.id;
            if(!sections.has(section))sections.set(section,[]);
            return;
        }
        if(isBlock(node)&&!containsBlock(node)){
            const text=visibleText(node).replace(/\s+/g,' ').trim();
            if(text)sections.get(section).push(text);
            return;
        }
        for(const child of node.children??[])take(child);
    }
    take(page.tree);
    return sections;
}
export function renderSearch(c,pages){
    const words=c.search==='body-words',body=words||c.search==='body',rows=[];
    for(const p of pages){
        const url=href(c.base,p.route);
        const blocks=body?proseBlocks(p):undefined;
        rows.push([p.title,'',url,blocks?.get('')]);
        for(const h of p.headings)if(h.id&&p.ids.has(h.id)&&h.text.trim())rows.push([p.title,h.text,url+'#'+encodeURIComponent(h.id),blocks?.get(h.id)]);
    }
    if(rows.length>20000)throw Error('Search index exceeds 20,000 entries; disable search or split the collection');
    const list=rows.map(([title,heading,url,blocks])=>'<li'+languageAttributes(c,{lang:'en'})+(body?' data-body="'+esc(JSON.stringify(blocks??[]))+'"':'')+'><a href="'+esc(url)+'">'+esc(title)+(heading?' <span>› '+esc(heading)+'</span>':'')+'</a></li>').join('');
    if(Buffer.byteLength(list,'utf8')>4*1024*1024)throw Error('Search index exceeds 4 MiB; disable search or split the collection');
    return renderDocument({
        head:'<title>Search | '+esc(c.title+(c.label?' '+c.label:''))+'</title><meta name="robots" content="noindex"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; style-src \'self\'; base-uri \'none\'; form-action \'none\'"><link rel="stylesheet" href="'+esc(href(c.base,'/_lume/site.css'))+'">'+c.theme.css.map(a=>'<link rel="stylesheet" href="'+esc(href(c.base,a.route))+'">').join('')+'<script defer src="'+esc(href(c.base,'/_lume/'+searchAsset(c.search)+'.js'))+'"></script>',
        body:'<main class="search-page"><p><a href="'+esc(href(c.base,c.entry))+'">← Back to documentation</a></p><h1>Search '+esc(c.label??c.title)+'</h1><p>Find page titles and section headings'+(body?', plus prose within sections':'')+' in this '+(c.label?'version':'documentation')+'. Browse the full list below; filtering is available when JavaScript is enabled.</p><div id="search-controls" hidden><label for="search-query">Search titles and headings'+(body?', plus prose':'')+'</label><div class="search-controls"><input id="search-query" type="search" maxlength="128" autocomplete="off"><button id="search-clear" type="button">Clear</button></div></div><p id="search-status" aria-live="polite" role="status">'+rows.length+' entries</p><ul id="search-results"'+(words?' data-locale="'+esc(c.lang)+'"':'')+'>'+list+'</ul></main>'
    });
}
