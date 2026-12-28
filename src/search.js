// Local title/heading lookup. The static list is the index and fallback.
import { searchNavigation } from './search-navigation.js';
import {normalizeSearch,searchLabel,searchEntries,searchSegments,rankSearch,rankArabicSearch,searchStatus,mountSearch} from './search-client.js';
import { renderDocument } from '../vendor/ssr/src/core/render.js';
import { languageAttributes, localizedDocument } from './language.js';
import {defaultMessages,messageText,messageAttribute,messageTemplate,headingTemplate,statusLocale} from './messages.js';
import { escapeHtml as esc } from '../vendor/ssr/src/core/utils.js';
const href=(base,route)=>base.slice(0,-1)+route;
export const searchRoute=c=>c.entry+'_search/';
export const searchAsset=(mode,localized=false,lang='en')=>(mode==='body-words'?'search-body-words'+(/^ar(?:-|$)/i.test(lang)?'-ar':''):mode==='body'?'search-body':'search')+(localized?'-localized':'');
// Index prose from the already sanitized article AST. Keep blocks separate:
// unrelated terms across a page are not matched together. Fenced code and
// executable/embedded content are excluded; inline code is visible prose.
const blockTags=new Set(['p','li','tr','summary','dt','dd']);
const ignoredTags=new Set(['pre','script','style','template','iframe']);
const isBlock=n=>blockTags.has(n.tagName);
const isSection=n=>/^h[1-6]$/.test(n.tagName)&&Boolean(n.properties.id);
const isBoundary=n=>ignoredTags.has(n.tagName)||n.tagName==='hr';
const containsBlock=n=>(n.children??[]).some(c=>isBlock(c)||isBoundary(c)||containsBlock(c));
// Called only for inline subtrees with no block or ignored-content boundary.
const visibleText=n=>n.type==='text'?n.value:(n.children??[]).map(visibleText).join('');
function proseBlocks(page){
    let section='';
    const sections=new Map([[section,[]]]);
    const sectionContainers=new WeakSet();
    // Mark heading ancestors separately from ordinary nested block boundaries.
    function markSectionContainers(node){
        if(ignoredTags.has(node.tagName))return false;
        if(isSection(node))return true;
        let containsSection=false;
        for(const child of node.children??[])if(markSectionContainers(child))containsSection=true;
        if(containsSection)sectionContainers.add(node);
        return containsSection;
    }
    if(page.headings.length)markSectionContainers(page.tree);
    function add(text){
        const prose=text.replace(/\s+/g,' ').trim();
        if(prose)sections.get(section).push(prose);
    }
    // Tight lists can contain bare inline text next to a nested block or
    // heading rather than paragraphs. Keep each run of text without combining
    // it with the neighboring block or section.
    function takeMixedBlock(node){
        let inline='';
        function flush(){add(inline);inline='';}
        function split(child){
            if(isBoundary(child)){flush();return;}
            if(isSection(child)||isBlock(child)){
                flush();
                take(child);
                return;
            }
            if(sectionContainers.has(child)||containsBlock(child)){
                for(const descendant of child.children)split(descendant);
            }else inline+=visibleText(child);
        }
        for(const child of node.children)split(child);
        flush();
    }
    function take(node){
        if(ignoredTags.has(node.tagName))return;
        if(isSection(node)){
            section=node.properties.id;
            if(!sections.has(section))sections.set(section,[]);
            return;
        }
        if(isBlock(node)){
            if(sectionContainers.has(node)||containsBlock(node)){takeMixedBlock(node);return;}
            add(visibleText(node));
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
        for(const h of p.headings)if(h.id&&p.ids.has(h.id)&&h.text.trim())rows.push([p.title,h.text,url+'#'+encodeURIComponent(h.id),blocks?.get(h.id),h.id===p.footnoteLabelId]);
    }
    if(rows.length>20000)throw Error('Search index exceeds 20,000 entries; disable search or split the collection');
    const list=rows.map(([title,heading,url,blocks,footnote])=>'<li'+languageAttributes(c,{lang:'en'})+(body?' data-body="'+esc(JSON.stringify(blocks??[]))+'"':'')+'><a href="'+esc(url)+'">'+esc(title)+(heading?' <span'+(footnote?messageAttribute(c,'footnotes'):'')+'>› '+esc(heading)+'</span>':'')+'</a></li>').join('');
    if(Buffer.byteLength(list,'utf8')>4*1024*1024)throw Error('Search index exceeds 4 MiB; disable search or split the collection');
    return searchShell(c,list,rows.length,body,words);
}

// Keep each existing search asset's URL. Emit only app code and the selected
// mode; the shared, reproducibly bundled Lume.js subset is a separate asset.
export function searchClient(mode,localized){
    const names=[normalizeSearch,searchLabel,searchEntries,searchSegments,rankSearch,searchStatus,searchNavigation,mountSearch];
    const arabic=mode==='search-body-words-ar';
    // Emit the additional ranking only for Arabic word-mode collections.
    // Keep the exact literals, other search assets and the bound UI shared.
    if(arabic)names.push(rankArabicSearch);
    const fallback=arabic?'\nconst literalRank=rankSearch;\nrankSearch=(...args)=>rankArabicSearch(literalRank,...args);':'';
    return '(()=>{\n'+names.map(fn=>fn.toString()).join('\n')+fallback+'\nmountSearch('+JSON.stringify(mode!=='search')+','+JSON.stringify(mode==='search-body-words'||arabic)+','+JSON.stringify(localized)+');\n})();\n';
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
    const status=`<p id="search-status" aria-live="polite" role="status" data-bind="status"${localized?' data-lang="statusLang" data-dir="statusDir"':''}${attr('searchCount')}${localized?statusData('searchCount','count')+statusData(empty,'empty'):''}>${esc(messageTemplate(c,'searchCount','{count}',count))}</p>`;
    const labelHtml=markedLabel?`<span lang="${esc(c.lang)}" dir="${c.dir??'ltr'}">${esc(label)}</span>`:esc(label);
    const heading=localized?headingTemplate(c,'searchHeading',label):esc(defaultMessages.searchHeading).replace('{title}',()=>labelHtml);
    const shell=localized?parts=>localizedDocument(c,parts):renderDocument;
    return shell({
        head:'<title>'+esc(messageTemplate(c,'searchTitle','{title}',title))+'</title><meta name="robots" content="noindex"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; style-src \'self\'; base-uri \'none\'; form-action \'none\'"><link rel="stylesheet" href="'+esc(href(c.base,'/_lume/site.css'))+'">'+c.theme.css.map(a=>'<link rel="stylesheet" href="'+esc(href(c.base,a.route))+'">').join('')+'<script defer src="'+esc(href(c.base,'/_lume/lume.global.js'))+'"></script><script defer src="'+esc(href(c.base,'/_lume/'+searchAsset(c.search,localized,c.lang)+'.js'))+'"></script>',
        body:`<main class="search-page"><p><a${attr('searchBack')} href="${esc(href(c.base,c.entry))}">${txt('searchBack')}</a></p><h1>${heading}</h1><p${attr(help)}>${txt(help)}</p><div id="search-controls" hidden data-hidden="hideControls"><label${attr(input)} for="search-query">${txt(input)}</label><div class="search-controls"><input id="search-query"${localized||markedLabel?' dir="auto"':''} type="search" maxlength="128" autocomplete="off" data-bind="query"><button${attr('searchClear')} id="search-clear" type="button" data-onclick="clear">${txt('searchClear')}</button></div></div>${status}<ul id="search-results"${words?' data-locale="'+esc(c.lang)+'"':''}>${list}</ul></main>`
    });
}
