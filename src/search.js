// Local title/heading lookup. The static list is the index and fallback.
import { renderDocument } from '../vendor/ssr/src/core/render.js';
import { escapeHtml as esc } from '../vendor/ssr/src/core/utils.js';
const href=(base,route)=>base.slice(0,-1)+route;
export const searchRoute=c=>c.entry+'_search/';
export function renderSearch(c,pages){
    const rows=[];
    for(const p of pages){
        const url=href(c.base,p.route);
        rows.push([p.title,'',url]);
        for(const h of p.headings)if(h.id&&p.ids.has(h.id)&&h.text.trim())rows.push([p.title,h.text,url+'#'+encodeURIComponent(h.id)]);
    }
    if(rows.length>20000)throw Error('Search index exceeds 20,000 entries; disable search or split the collection');
    const list=rows.map(([title,heading,url])=>'<li><a href="'+esc(url)+'">'+esc(title)+(heading?' <span>› '+esc(heading)+'</span>':'')+'</a></li>').join('');
    if(Buffer.byteLength(list,'utf8')>4*1024*1024)throw Error('Search index exceeds 4 MiB; disable search or split the collection');
    return renderDocument({
        head:'<title>Search | '+esc(c.title+(c.label?' '+c.label:''))+'</title><meta name="robots" content="noindex"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; style-src \'self\'; base-uri \'none\'; form-action \'none\'"><link rel="stylesheet" href="'+esc(href(c.base,'/_lume/site.css'))+'">'+c.theme.css.map(a=>'<link rel="stylesheet" href="'+esc(href(c.base,a.route))+'">').join('')+'<script defer src="'+esc(href(c.base,'/_lume/search.js'))+'"></script>',
        body:'<main class="search-page"><p><a href="'+esc(href(c.base,c.entry))+'">← Back to documentation</a></p><h1>Search '+esc(c.label??c.title)+'</h1><p>Find page titles and section headings in this '+(c.label?'version':'documentation')+'. Browse the full list below; filtering is available when JavaScript is enabled.</p><div id="search-controls" hidden><label for="search-query">Search titles and headings</label><div class="search-controls"><input id="search-query" type="search" maxlength="128" autocomplete="off"><button id="search-clear" type="button">Clear</button></div></div><p id="search-status" aria-live="polite" role="status">'+rows.length+' entries</p><ul id="search-results">'+list+'</ul></main>'
    });
}
