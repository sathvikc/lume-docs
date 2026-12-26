// Local title/heading lookup. The static list is the index and fallback.
import { searchNavigation } from './search-navigation.js';
import { renderDocument } from '../vendor/ssr/src/core/render.js';
import { languageAttributes, localizedDocument } from './language.js';
import {defaultMessages,messageText,messageAttribute,messageTemplate,headingTemplate,statusLocale} from './messages.js';
import { escapeHtml as esc } from '../vendor/ssr/src/core/utils.js';
const href=(base,route)=>base.slice(0,-1)+route;
export const searchRoute=c=>c.entry+'_search/';
export const searchAsset=(mode,localized=false)=>(mode==='body-words'?'search-body-words':mode==='body'?'search-body':'search')+(localized?'-localized':'');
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
    return searchShell(c,list,rows.length,body,words);
}

// The localized variant
// changes only their single status assignment, consuming escaped data attributes
// rather than interpolating translated text into executable JavaScript.
export function localizedSearchClient(source){
    const statement=/status\.textContent=count===0\?'No matching titles(?: or headings|, headings or prose)':count\+' entries';/g;
    if((source.match(statement)??[]).length!==1)throw Error('Unexpected search status assignment');
    return source.replace(statement,`const key=count===0?'empty':'count';
        status.setAttribute('lang',status.getAttribute('data-'+key+'-lang'));
        status.setAttribute('dir',status.getAttribute('data-'+key+'-dir'));
        status.textContent=status.getAttribute('data-'+key).replace('{count}',()=>String(count));`);
}
// Keep the shared navigation helper private to each existing search asset.
export function searchClient(source,localized){
    const body=localized?localizedSearchClient(source):source;
    return '(()=>{\n'+searchNavigation.toString()+'\n'+body+'\n})();\n';
}
function searchShell(c,list,count,body,words){
    const localized=c.messages!==undefined;
    // An English, untranslated shell still contains an author-supplied locale name.
    const markedLabel=!localized&&(c.lang.split('-')[0]!=='en'||c.dir==='rtl');
    const title=c.title+(c.label?' '+c.label:''),label=c.label??c.title;
    const version=c.label&&(!localized||c.versioned!==false);
    const help=body?(version?'searchBodyVersionHelp':'searchBodyHelp'):(version?'searchVersionHelp':'searchHelp');
    const input=body?'searchBodyInput':'searchInput',empty=body?'searchBodyEmpty':'searchEmpty';
    const txt=key=>messageText(c,key),attr=key=>localized?messageAttribute(c,key):'';
    const statusData=(key,name)=>{const locale=statusLocale(c,key);return ` data-${name}="${txt(key)}" data-${name}-lang="${locale.lang}" data-${name}-dir="${locale.dir}"`;};
    const status=`<p id="search-status" aria-live="polite" role="status"${attr('searchCount')}${localized?statusData('searchCount','count')+statusData(empty,'empty'):''}>${esc(messageTemplate(c,'searchCount','{count}',count))}</p>`;
    const labelHtml=markedLabel?`<span lang="${esc(c.lang)}" dir="${c.dir??'ltr'}">${esc(label)}</span>`:esc(label);
    const heading=localized?headingTemplate(c,'searchHeading',label):esc(defaultMessages.searchHeading).replace('{title}',()=>labelHtml);
    const shell=localized?parts=>localizedDocument(c,parts):renderDocument;
    return shell({
        head:'<title>'+esc(messageTemplate(c,'searchTitle','{title}',title))+'</title><meta name="robots" content="noindex"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; style-src \'self\'; base-uri \'none\'; form-action \'none\'"><link rel="stylesheet" href="'+esc(href(c.base,'/_lume/site.css'))+'">'+c.theme.css.map(a=>'<link rel="stylesheet" href="'+esc(href(c.base,a.route))+'">').join('')+'<script defer src="'+esc(href(c.base,'/_lume/'+searchAsset(c.search,localized)+'.js'))+'"></script>',
        body:`<main class="search-page"><p><a${attr('searchBack')} href="${esc(href(c.base,c.entry))}">${txt('searchBack')}</a></p><h1>${heading}</h1><p${attr(help)}>${txt(help)}</p><div id="search-controls" hidden><label${attr(input)} for="search-query">${txt(input)}</label><div class="search-controls"><input id="search-query"${localized||markedLabel?' dir="auto"':''} type="search" maxlength="128" autocomplete="off"><button${attr('searchClear')} id="search-clear" type="button">${txt('searchClear')}</button></div></div>${status}<ul id="search-results"${words?' data-locale="'+esc(c.lang)+'"':''}>${list}</ul></main>`
    });
}
