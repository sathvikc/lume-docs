import { readFile, realpath, mkdir, writeFile, copyFile, mkdtemp, rm, chmod, rmdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeSlug from 'rehype-slug';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import rehypeStringify from 'rehype-stringify';
import { visit } from 'unist-util-visit';
import { renderDocument } from '../vendor/ssr/src/core/render.js';
import { escapeHtml } from '../vendor/ssr/src/core/utils.js';
import { marker, markerText, ownedOutput, replaceOutput } from './output.js';
import { normalizeGithubSource, sourceUrl, githubPath } from './github-source.js';
import { hasDirectoryNavigation, normalizeSiteOptions, resolveRedirects } from './site-options.js';
import details from './details.js';
import {preserveInlineSemantics} from './inline-semantics.js';
import {calloutClasses,convertCallouts} from './callouts.js';
import {prepareHighlighting} from './highlight.js';
import {watchMarkdown,cachedMarkdown} from './watch-markdown.js';
import {demoPolicy,demoFrame} from './trusted-demo.js';
import { mergeTheme, prepareTheme, checkThemeTargets, preparePageLinks } from './theme.js';
import { createHash } from 'node:crypto';
import { readFrontmatter } from './frontmatter.js';
import { searchRoute, renderSearch, searchAsset, searchClient } from './search.js';
import { defaultMessages, normalizeMessages, messageText, messageAttribute, messageProperties, messageTemplate, entryLocale, message, statusLocale } from './messages.js';
export {defaultMessages};
import { normalizeLanguage, localizedDocument, languageAttributes } from './language.js';
import { normalizeTranslations, linkTranslations, compactLanguageLinks } from './translations.js';
import { normalizeVersionTopics, linkVersionTopics, equivalentVersionPage } from './version-topics.js';
import { linkDiagnostic,isLinkDiagnostic,checkDiagnostics } from './link-diagnostics.js';
import { labelTaskItem } from './task-labels.js';
import { headingTitle } from './page-title.js';
import { prepareDownloads } from './downloads.js';
import { prepareSnippets, includeSnippets } from './snippets.js';
import { normalizeSiteUrl, canonicalUrl, renderSitemap, renderLanguageAlternates } from './discovery.js';
import { safePath, inventory, markdownType, imageTypes, assetTypes, climbsAboveSource } from './source-files.js';
import { makeOutputReserve } from './output-reserve.js';
import { prepareLegacySpa, legacyFallback } from './legacy-spa.js';

const parserFor=schema=>unified().use(remarkParse).use(remarkGfm).use(details).use(remarkRehype).use(rehypeSlug).use(rehypeSanitize,schema);
const parser=parserFor();
const calloutParser=parserFor({
    ...defaultSchema,tagNames:[...defaultSchema.tagNames,'aside'],
    attributes:{...defaultSchema.attributes,aside:[['className',...calloutClasses],['role','note']]}
});
const stringify = unified().use(rehypeStringify);
const compare = (a,b) => a < b ? -1 : a > b ? 1 : 0;
const contains = (a,b) => {const rel = path.relative(a,b);return rel === '' || (!rel.startsWith('..'+path.sep) && rel !== '..' && !path.isAbsolute(rel));};
const canonicalIfPresent=async p=>{try{return await realpath(p);}catch(e){if(e.code==='ENOENT')return p;throw e;}};
export const defineConfig = config => config;
const normalizeCallouts=value=>{
    if(value!==undefined&&typeof value!=='boolean')throw Error('callouts must be true or false');
    return value??false;
};

async function normalizeSingle(config={}, cwd=process.cwd(), sourceRoots) {
    const root = await realpath(cwd);
    const source = await safePath(root,config.source ?? 'docs');
    const outDir = await safePath(root,config.outDir ?? 'dist-docs');
    if (contains(source,outDir)||contains(outDir,source)||outDir===root||source===root) throw new Error('Source and output must be separate project directories');
    // Output must be a direct child: do not create or remove arbitrary paths.
    if(path.dirname(outDir)!==root) throw new Error('Output directory must be a direct child of the project');
    const base = config.base ?? '/';
    if (typeof base!=='string'||!/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(base)) throw new Error('Base must be / or /project/');
    const title = config.title ?? 'Documentation';
    if(typeof title!=='string'||!title.trim()) throw new Error('Title must be nonempty text');
    const siteUrl=normalizeSiteUrl(config.siteUrl,base);
    if(config.sitemap!==undefined&&typeof config.sitemap!=='boolean')throw Error('sitemap must be true or false');
    if(config.sitemap&&!siteUrl)throw Error('sitemap requires siteUrl');
    const githubSource=normalizeGithubSource(config.githubSource), options=normalizeSiteOptions(config,hasDirectoryNavigation(config.navigation)?await inventory(source):undefined);
    if(options.unavailableLinks.size&&!githubSource)throw Error('unavailableLinks requires pinned githubSource provenance');
    if(config.frontmatter!==undefined&&typeof config.frontmatter!=='boolean')throw Error('frontmatter must be true or false');
    if(config.search!==undefined&&typeof config.search!=='boolean'&&config.search!=='body'&&config.search!=='body-words')throw Error('search must be true, false, body or body-words');
    const callouts=normalizeCallouts(config.callouts);
    if(config.inlineSemantics!==undefined&&typeof config.inlineSemantics!=='boolean')throw Error('inlineSemantics must be true or false');
    const inlineSemantics=config.inlineSemantics??false;
    const language=normalizeLanguage(config.lang,config.dir),messages=normalizeMessages(config.messages);
    const frontmatter=config.frontmatter??false;
    const theme=await prepareTheme(config.theme, {root,outDir,safePath,contains});
    const downloads=config.downloads===undefined?[]:await prepareDownloads(config.downloads,{root,outDir:await canonicalIfPresent(outDir),
        sources:sourceRoots??[await canonicalIfPresent(source)],entry:options.entry,safePath,contains});
    const snippets=config.snippets===undefined?undefined:await prepareSnippets(config.snippets,{root,outDir:await canonicalIfPresent(outDir),
        sources:sourceRoots??[await canonicalIfPresent(source)],safePath,contains});
    return {root,source,outDir,base,title,siteUrl,sitemap:config.sitemap??false,githubSource,theme,downloads,snippets,frontmatter,callouts,inlineSemantics,...language,messages,search:config.search??false,...options};
}
// Collections share one output, but each has its own source namespace,
// navigation and immutable provenance. A single source remains the default.
export async function normalizeConfig(config={},cwd=process.cwd()) {
    if(config.collections===undefined){
        if(config.translations!==undefined)throw Error('translations requires collections');
        if(config.versionTopics!==undefined)throw Error('versionTopics requires collections');
        return normalizeSingle(config,cwd);
    }
    if(config.headingAliases!==undefined)throw Error('headingAliases belongs in each collection, not the site config');
    if(config.inlineSemantics!==undefined&&typeof config.inlineSemantics!=='boolean')throw Error('inlineSemantics must be true or false');
    const translations=normalizeTranslations(config.translations);
    const versionTopics=normalizeVersionTopics(config.versionTopics);
    if(!Array.isArray(config.collections)||config.collections.length<2||
        config.downloads!==undefined||config.snippets!==undefined||config.source!==undefined||config.navigation!==undefined||config.githubSource!==undefined||config.unavailableLinks!==undefined)
        throw Error('collections requires at least two independent source configurations');
    const siteLanguage=normalizeLanguage(config.lang,config.dir),siteMessages=normalizeMessages(config.messages);
    const shared={base:config.base,title:config.title,outDir:config.outDir,siteUrl:config.siteUrl,sitemap:config.sitemap,headingIds:config.headingIds,frontmatter:config.frontmatter,callouts:normalizeCallouts(config.callouts),inlineSemantics:config.inlineSemantics,search:config.search,lang:config.lang,dir:config.dir};
    const labels=new Set(), collections=[], sourceRoots=[];
    const root=await realpath(cwd);
    // Resolve every source before reading any declared download. A collection
    // may not expose another collection's documentation as a download.
    for(const item of config.collections){
        if(item?.translations!==undefined)throw Error('translations belongs in the site config, not a collection');
        if(item?.versionTopics!==undefined)throw Error('versionTopics belongs in the site config, not a collection');
        if(item?.sitemap!==undefined)throw Error('sitemap belongs in the site config, not a collection');
        if(item?.legacySpa!==undefined)throw Error('legacySpa belongs in the site config, not a collection');
        if(!item||typeof item.label!=='string'||!item.label.trim()||labels.has(item.label)||typeof item.source!=='string'||typeof item.entry!=='string'||
            (item.noindex!==undefined&&typeof item.noindex!=='boolean')||(item.versioned!==undefined&&typeof item.versioned!=='boolean'))throw Error('Each collection needs a unique label, source and entry');
        const source=await canonicalIfPresent(await safePath(root,item.source));
        if(sourceRoots.some(other=>contains(other,source)||contains(source,other)))throw Error('Collection source directories must not overlap');
        sourceRoots.push(source);labels.add(item.label);
    }
    for(const item of config.collections){
        const locale=normalizeLanguage(item.lang===undefined?shared.lang:item.lang,item.dir===undefined?shared.dir:item.dir);
        const overrides=normalizeMessages(item.messages);
        const inherited=locale.lang===siteLanguage.lang&&(locale.dir??'ltr')===(siteLanguage.dir??'ltr')?siteMessages:undefined;
        const messages=siteMessages===undefined&&overrides===undefined?undefined:{...inherited,...overrides};
        const collection=await normalizeSingle({...shared,source:item.source,entry:item.entry,navigation:item.navigation,
            githubSource:item.githubSource,downloads:item.downloads,snippets:item.snippets,search:item.search??config.search,frontmatter:item.frontmatter??config.frontmatter,callouts:item.callouts===undefined?shared.callouts:item.callouts,inlineSemantics:item.inlineSemantics===undefined?shared.inlineSemantics:item.inlineSemantics,lang:locale.lang,dir:locale.dir,messages,headingIds:item.headingIds??config.headingIds,unavailableLinks:item.unavailableLinks,headingAliases:item.headingAliases,theme:mergeTheme(config.theme,item.theme)},cwd,sourceRoots);
        if(collections.some(other=>other.entry.toLowerCase()===collection.entry.toLowerCase()))throw Error('Collection entries must be distinct');
        collections.push({...collection,label:item.label,noindex:item.noindex??false,versioned:item.versioned??true,languageSwitching:translations!==undefined,assetPrefix:collection.entry+'_assets/'});
    }
    const site=normalizeSiteOptions({entry:config.entry??collections[0].entry,redirects:config.redirects,legacySpa:config.legacySpa});
    if(!collections.some(collection=>collection.entry===site.entry))throw Error('Site entry must be a collection entry');
    return {...collections[0],...site,collections,translations,versionTopics};
}
const textOf = n => n.type==='text'?n.value:(n.children??[]).map(textOf).join('');
const routeOf = f => {
    const noExt=f.replace(markdownType,'');
    const root=noExt.replace(/(^|\/)(?:index|README)$/i,'');
    return '/'+(root?root+'/':'');
};
const href = (base,route) => base.slice(0,-1)+route;
// Structured landing metadata becomes ordinary HAST, not raw HTML. Links
// pass through the same graph validation as links written in Markdown.
function homeNodes(home){
    if(!home)return [];
    const text=value=>({type:'text',value});
    const el=(tagName,children,properties={})=>({type:'element',tagName,properties,children});
    const anchor=(label,href,sourceField)=>({...el('a',[text(label)],{href}),data:{sourceField}});
    const nodes=[];
    if(home.tagline)nodes.push(el('p',[text(home.tagline)],{className:['home-tagline']}));
    if(home.actions.length)nodes.push(el('ul',home.actions.map((a,i)=>el('li',[anchor(a.text,a.link,'hero.actions['+i+'].link')])),{className:['home-actions']}));
    if(home.features.length)nodes.push(el('ul',home.features.map((f,i)=>el('li',[
        el('h2',f.link?[anchor(f.title,f.link,'features['+i+'].link')]:[text(f.title)]),
        ...(f.details?[el('p',[text(f.details)])]:[])
    ])),{className:['home-features']}));
    return nodes;
}
function layout(c,page,pages,collections,legacyScript) {
    const esc = escapeHtml;
    const txt=key=>messageText(c,key),attr=key=>messageAttribute(c,key);
    // Preserve the default accessible names. When a document leaves
    // a landmark untranslated, refer to a language-marked hidden text node
    // rather than changing the language of the entire navigation container.
    const reserved=new Set(page.ids);reserved.add('content');
    const landmark=(key,suffix='')=>{
        const value=txt(key),language=attr(key);
        if(!language)return {name:`aria-label="${value}"`,node:''};
        let id='lume-label-'+key+suffix;while(reserved.has(id))id='lume-'+id;reserved.add(id);
        return {name:`aria-labelledby="${id}"`,node:`<span hidden id="${id}"${language}>${value}</span>`};
    };
    const versionName=landmark('versions'),docName=landmark('documentation'),homeName=landmark('documentation','-home'),pagerName=landmark('pager'),outlineName=landmark('outline');
    const current = pages.indexOf(page);
    const link = (p,label) => `<a href="${esc(href(c.base,p.route))}">${esc(label ?? p.title)}</a>`;
    const navLink=p=>`<li><a href="${esc(href(c.base,p.route))}"${p===page?' aria-current="page"':''}>${esc(p.navTitle??p.title)}</a></li>`;
    const byFile=new Map(pages.map(p=>[p.file,p]));
    const groupLink=g=>`<li class="nav-group"><details${g.open||current>=g.start&&current<g.end?' open':''}><summary>${esc(g.title)}</summary><ul>${g.children.map(item=>item.children?groupLink(item):navLink(byFile.get(item.file))).join('')}</ul></details></li>`;
    const navigation=c.navigation.length?c.navigation.map(groupLink).join(''):pages.map(navLink).join('');
    const compactLanguages=compactLanguageLinks(page.translations);
    const disclosureGroup=compactLanguages?' name="lume-header-navigation"':'';
    const versionGroups=collections.filter(group=>group.c.versioned!==false&&(!c.languageSwitching||group.c.lang===c.lang));
    const versions=c.versioned!==false&&versionGroups.length>1?`<nav ${versionName.name} class="versions${compactLanguages?' language-coexist':''}">${versionName.node}<details${disclosureGroup}><summary>${esc(c.label)}</summary><ul>${versionGroups.map(group=>{
        const equivalent=equivalentVersionPage(page,group);
        const target=equivalent?.route??group.c.entry;
        const suffixAttr=messageAttribute(group.c,'introduction'),suffixText=messageText(group.c,'introduction');
        const suffix=equivalent?'':suffixAttr?` <span${suffixAttr}>${suffixText}</span>`:' '+suffixText;
        return `<li><a href="${esc(href(c.base,target))}"${group.c===c?' aria-current="page"':''}${languageAttributes(group.c,c)}>${esc(group.c.label)}${suffix}</a></li>`;
    }).join('')}</ul></details></nav>`:'';
    let skipId='content';while(page.ids.has(skipId))skipId='lume-'+skipId;
    const toc = page.headings.map(v => `<li><a href="#${esc(encodeURIComponent(v.id))}"${v.id===page.footnoteLabelId?messageAttribute(c,'footnotes'):''}>${esc(v.text)}</a></li>`).join('');
    // Markdown is serialized from a sanitized AST. A trusted demo, if
    // present, is a separate escaped srcdoc attribute, not host markup.
    const html = stringify.stringify(page.tree);
    const theme=c.theme;
    const linkList=(links,className,key,compact=false)=>{
        if(!links?.length)return '';
        const named=landmark(key);
        const list=`<ul>${links.map(({text,url,lang,dir})=>`<li><a href="${esc(url.startsWith('/')?href(c.base,url):url)}"${lang?` lang="${esc(lang)}" hreflang="${esc(lang)}"`:''}${dir?` dir="${dir}"`:''}${lang&&url===page.route?' aria-current="page"':''}>${esc(text)}</a></li>`).join('')}</ul>`;
        const content=compact?`<details${disclosureGroup}><summary><span${attr(key)}>${txt(key)}</span>: <bdi lang="${c.lang}" dir="${c.dir??'ltr'}">${esc(c.label)}</bdi></summary>${list}</details>`:list;
        return `<nav class="${className}" ${named.name}>${named.node}${content}</nav>`;
    };
    const themeLinks=linkList(theme.links,'header-links','siteLinks');
    const languages=linkList(page.translations,compactLanguages?'header-links languages language-compact':'header-links languages','languages',compactLanguages);
    const pageLinks=linkList(page.pageLinks,'page-links','pageLinks');
    const brand=theme.brand??c.title;
    const copyLabels=page.copyCode?Object.fromEntries(['copyCode','codeCopied','copyFailed'].map(key=>[key,{text:message(c,key),...statusLocale(c,key)}])):undefined;
    const copyStyle=page.copyCode?'<link rel="stylesheet" href="'+esc(href(c.base,'/_lume/copy-code.css'))+'" />':'';
    const copyTemplate='<template data-lume-copy-template><div class="lume-copy-controls"><button type="button" data-bind="buttonText" data-lang="buttonLang" data-dir="buttonDir" data-onclick="copy"></button><span role="status" aria-atomic="true" data-bind="status" data-lang="statusLang" data-dir="statusDir"></span></div></template>';
    const copyScript=page.copyCode?copyTemplate+'<script defer src="'+esc(href(c.base,'/_lume/lume.global.js'))+'"></script><script defer src="'+esc(href(c.base,'/_lume/copy-code.js'))+'" data-copy-messages="'+esc(JSON.stringify(copyLabels))+'"></script>':'';
    const logoImage=theme.logo?`<img class="brand-logo" src="${esc(href(c.base,theme.logo.route))}" alt="" />`:'';
    const logo=theme.darkLogo?`<picture><source media="(prefers-color-scheme: dark)" srcset="${esc(href(c.base,theme.darkLogo.route))}" />${logoImage}</picture>`:logoImage;
    const branding=logo?logo+' '+esc(brand):esc(brand);
    const favicon=theme.favicon;
    const faviconLink=favicon?'<link rel="icon" href="'+esc(href(c.base,favicon.route))+'" type="'+
        (favicon.route.endsWith('.png')?'image/png':'image/vnd.microsoft.icon')+'" />':'';
    return localizedDocument(c,{
        scripts:copyScript,
        head: `${page.trustedDemo?demoPolicy(page.trustedDemo):''}${legacyScript?'<script>'+legacyScript+'</script>':''}<title>${esc(page.title+' | '+c.title+(c.label?' '+c.label:''))}</title>${page.description?'<meta name="description" content="'+esc(page.description)+'" />':''}${faviconLink}<link rel="stylesheet" href="${esc(href(c.base,'/_lume/site.css'))}" />${copyStyle}${theme.css.map(asset=>`<link rel="stylesheet" href="${esc(href(c.base,asset.route))}" />`).join('')}${c.noindex?'<meta name="robots" content="noindex">':''}${c.siteUrl?`<link rel="canonical" href="${esc(canonicalUrl(c.siteUrl,href(c.base,page.route)))}" />`:''}${renderLanguageAlternates(page)}`,
        body: `<a class="skip"${attr('skip')} href="#${esc(skipId)}">${txt('skip')}</a><header><a href="${esc(href(c.base,c.entry))}">${branding}</a>${themeLinks}${languages}${c.search?'<a class="search-link"'+attr('search')+' href="'+esc(href(c.base,searchRoute(c)))+'">'+txt('search')+'</a>':''}${versions}</header>${theme.announcement?`<p class="announcement">${esc(theme.announcement)}</p>`: ''}<div class="layout${page.home?' home-layout':''}${theme.toc?'':' no-toc'}">${page.home?'':`<nav ${docName.name}>${docName.node}<ul>${navigation}</ul></nav>`}<main id="${esc(skipId)}"><article${page.home?' class="home-page"':''}><h1>${page.titleHtml??esc(page.title)}</h1>${html}${page.trustedDemo?demoFrame(page.trustedDemo):''}</article>${c.githubSource&&theme.sourceLink?`<p class="source-link"><a${attr('source')} href="${esc(sourceUrl(c.githubSource,page.file))}">${txt('source')}</a></p>`: ''}${pageLinks}${theme.pager&&!page.home?`<nav ${pagerName.name} class="pager">${pagerName.node}${current>0?link(pages[current-1],messageTemplate(c,'previousPage','{title}',pages[current-1].navTitle??pages[current-1].title)):''}${current<pages.length-1?link(pages[current+1],messageTemplate(c,'nextPage','{title}',pages[current+1].navTitle??pages[current+1].title)):''}</nav>`:''}${page.home?`<nav class="home-navigation" ${homeName.name}>${homeName.node}<details open><summary${attr('browse')}>${txt('browse')}</summary><ul>${navigation}</ul></details></nav>`:''}</main>${theme.toc&&!page.home?`<aside><nav ${outlineName.name}>${outlineName.node}<strong${attr('outline')}>${txt('outline')}</strong><ul>${toc}</ul></nav></aside>`:''}</div>${theme.footer?`<footer class="site-footer">${esc(theme.footer)}</footer>`:''}`
    });
}
async function collect(c,reserve,cache) {
    const files=await inventory(c.source);
    for(const file of c.headingAliases.keys())if(!files.includes(file))throw Error('Unused headingAliases file: '+file);
    const pages=[],assets=new Map(),sourceMap=new Map(),routes=new Map();
    for(const asset of c.downloads){reserve(asset.route.slice(1));assets.set(asset.route,asset);}
    for(const file of files) {
        if(markdownType.test(file)) {
            const option=c.pageOptions.get(file);
            if(c.pageOptions.size&&!option)throw Error('Markdown file missing from navigation: '+file);
            const route=option?.route??(c.label?c.entry.slice(0,-1)+routeOf(file):routeOf(file));reserve(route.slice(1)+'index.html');
            if(option?.trustedDemo&&route==='/')throw Error('trustedDemo cannot be the root route');
            const input=await readFile(path.join(c.source,file),'utf8');
            const metadata=c.frontmatter?readFrontmatter(input,file):{body:input};
            const sourceLineOffset=input.slice(0,input.length-metadata.body.length).split('\n').length-1;
            const markdownParser=c.callouts?calloutParser:parser;
            // Snippets and callout labels depend on external inputs. Keep
            // those paths uncached; still validate every page after parsing.
            const tree=await cachedMarkdown(!c.callouts&&c.snippets===undefined?cache:undefined,metadata.body,c.pageOptions.size>0,async()=>{
                const markdown=markdownParser.parse(metadata.body);
                includeSnippets(markdown,c.snippets,file);
                // The existing Lume.js manifest also generates a GitHub reading
                // footer. Omit only the exact terminal marked paragraph.
                const tail=markdown.children.slice(-4);
                if(c.pageOptions.size&&tail.length===4&&tail[0].type==='thematicBreak'&&tail[1].type==='html'&&tail[1].value.trim()==='<!-- lume:nav -->'&&tail[2].type==='paragraph'&&tail[3].type==='html'&&tail[3].value.trim()==='<!-- /lume:nav -->')markdown.children.splice(-4);
                if(c.callouts)convertCallouts(markdown,metadata.body,c);
                if(c.inlineSemantics)preserveInlineSemantics(markdown);
                return markdownParser.run(markdown);
            },c.inlineSemantics);
            let title=file.split('/').pop().replace(markdownType,''); let first=true;
            const headings=[], ids=new Set(), overrides=new Map(option?.headingOverrides);
            const noteHeadings=new WeakSet();
            let footnoteLabelId,titleAnchor,titleFragment;
            const safeHeadingTargets=c.headingIds==='safe'?new Set():undefined;
            const aliases=c.headingAliases.get(file), aliasTargets=aliases?new Map():undefined;
            visit(tree,'element',(node,index,parent)=>{
                // A generated note definition can contain headings. None is
                // a document title, even when the page has no authored H1.
                if(first&&node.tagName==='section'&&node.properties.dataFootnotes===true)
                    visit(node,'element',child=>{if(child.tagName==='h1')noteHeadings.add(child);});
                if(node.tagName==='li')labelTaskItem(node);
                // Scrollable code blocks and tables must be reachable by keyboard.
                if(node.tagName==='pre'||node.tagName==='table')node.properties.tabIndex=0;
                if(node.tagName==='pre'&&c.dir==='rtl')node.properties.dir='ltr';
                // Migration mode preserves public heading fragments. Other
                // sanitized IDs stay prefixed.
                const heading=/^h[1-6]$/.test(node.tagName);
                // GFM footnote names come from the parser, not the author.
                // Localize the sanitized per-page tree, not the shared cache.
                const generatedFootnoteLabel=heading&&node.properties.id==='user-content-footnote-label'&&index===0&&
                    parent?.tagName==='section'&&parent.properties.dataFootnotes===true;
                if(generatedFootnoteLabel){
                    node.children=[{type:'text',value:message(c,'footnotes')}];
                    Object.assign(node.properties,messageProperties(c,'footnotes'));
                }
                if(Object.hasOwn(node.properties,'dataFootnoteBackref')){
                    const count=node.properties.ariaLabel.slice('Back to reference '.length);
                    node.properties.ariaLabel=messageTemplate(c,'footnoteBack','{count}',count);
                    Object.assign(node.properties,messageProperties(c,'footnoteBack'));
                }
                if(heading&&c.headingIds==='github'&&typeof node.properties.id==='string'){
                    node.properties.id=node.properties.id.replace(/^user-content-/,'');
                    const original=node.properties.id;
                    if(overrides.has(original)){node.properties.id=overrides.get(original);overrides.delete(original);}
                }
                // The generated footnote label is also a heading in GitHub mode.
                if(c.headingIds==='github'&&node.properties.dataFootnoteRef)
                    node.properties.ariaDescribedBy=node.properties.ariaDescribedBy.map(id=>id.replace(/^user-content-/,''));
                const id=node.properties.id;
                if(typeof id==='string'){if(ids.has(id))throw new Error('Duplicate ID in '+file);ids.add(id);}
                if(heading){
                    if(typeof id==='string'){
                        if(generatedFootnoteLabel)footnoteLabelId=id;
                        else safeHeadingTargets?.add(id);
                        if(id!=='footnote-label'&&id!=='user-content-footnote-label')aliasTargets?.set(id,node);
                    }
                    if(node.tagName==='h1'&&first&&!noteHeadings.has(node)){
                        const heading=headingTitle(node);
                        if(!metadata.title||heading.text===metadata.title){
                            title=heading.text||title;node.tagName='div';node.properties.className=['page-anchor'];first=false;
                            if(heading.fragment){
                                titleAnchor=node;titleFragment=heading.fragment;
                                if(!heading.text)titleFragment.unshift({type:'text',value:title});
                                // Keep references in the tree until IDs and links are validated.
                                node.children=[...titleFragment];
                            }else node.children=[];
                            return;
                        }
                    }
                    if(node.tagName==='h1'){node.tagName='h2';if(!noteHeadings.has(node))first=false;}
                    headings.push({id,text:textOf(node)});
                }
            });
            if(overrides.size)throw Error('Unused headingOverrides in '+file+': '+[...overrides.keys()].join(', '));
            // Add inert fragment targets only after the canonical headings and
            // all sanitized IDs are known. Aliases never become index entries
            // or resolve to another alias, and do not change heading text.
            if(aliases){
                const idOf=slug=>c.headingIds==='safe'?'user-content-'+slug:slug;
                for(const [old,current] of aliases){
                    const id=idOf(old),target=aliasTargets.get(idOf(current));
                    if(!target)throw Error('headingAliases target not found in '+file+': '+current);
                    if(ids.has(id))throw Error('headingAliases duplicate ID in '+file+': '+old);
                    ids.add(id);
                    safeHeadingTargets?.add(id);
                    target.children.unshift({type:'element',tagName:'span',properties:{id,ariaHidden:'true'},children:[]});
                }
            }
            title=metadata.title??title;
            tree.children.unshift(...homeNodes(metadata.home));
            const page={file,route,title,sourceLineOffset,description:metadata.description,home:!!metadata.home,tree,ids,headings,footnoteLabelId,titleAnchor,titleFragment,safeHeadingTargets,headingIds:c.headingIds,navTitle:option?.title,rank:option?.rank,trustedDemo:option?.trustedDemo};
            pages.push(page);sourceMap.set('/'+file,page);routes.set(route,page);
        } else if(assetTypes(file)) {const route=(c.assetPrefix??'/')+file;reserve(route.slice(1));if(assets.has('/'+file))throw Error('Asset link collision: '+file);assets.set('/'+file,{source:path.join(c.source,file),route});}
        else throw new Error('Unsupported content file: '+file);
    }
    if(!routes.has(c.entry))throw new Error(c.entry==='/'?'Add index.md or README.md at the source root (.markdown also accepted)':'Entry route not found: '+c.entry);
    if(c.pageOptions.size!==0&&c.pageOptions.size!==pages.length)throw Error('Navigation includes unavailable Markdown files');
    pages.sort((a,b)=>c.pageOptions.size?a.rank-b.rank:a.route==='/'?-1:b.route==='/'?1:compare(a.route,b.route));
    return {c,pages,assets,sourceMap,routes};
}
// Diagnostic text is for logs, not link resolution. Keep source usage positions
// when the Markdown parser provides them; never guess one for generated nodes.
const logText=value=>value.slice(0,240).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,
    ch=>ch.length===1?'\\u'+ch.charCodeAt(0).toString(16).padStart(4,'0'):'\\u{'+ch.codePointAt(0).toString(16)+'}')+(value.length>240?'…':'');
function diagnosticDestination(value){
    if(typeof value!=='string'||!value)return '(URL unavailable)';
    // Even malformed authority syntax can contain user info. Omit any
    // failing destination with an @ delimiter (including an encoded one).
    if(/@|%40/i.test(value))return '(destination with @ omitted)';
    const query=value.indexOf('?'),fragment=value.indexOf('#');
    if(query!==-1&&(fragment===-1||query<fragment))value=value.slice(0,query)+'?[query omitted]'+(fragment===-1?'':value.slice(fragment));
    return logText(value);
}
function brokenLink(c,page,node,value,reason){
    const pos=node.position?.start;
    const location=pos&&Number.isInteger(pos.line)&&Number.isInteger(pos.column)
        ? ':'+(pos.line+page.sourceLineOffset)+':'+pos.column
        : node.data?.sourceField?' (frontmatter '+node.data.sourceField+')':' (generated link; no source position)';
    return linkDiagnostic('Broken or unsafe URL in '+(c.label?logText(c.label)+' ':'')+page.file+location+': '+diagnosticDestination(value)+' ('+reason+')');
}
function validateLinkPrerequisites({c,assets,sourceMap},allRoutes){
    for(const [file,route] of c.githubSource?.localRoutes??[]){
        if(sourceMap.has('/'+file)||assets.has('/'+file)||!allRoutes.has(route))throw Error('Invalid githubSource localRoutes target: '+file+' → '+route);
    }
}
function resolveLinks({c,pages,assets,sourceMap,routes},allRoutes,diagnostics){
    const origin='https://docs.invalid';
    const used=new Set();
    if(!diagnostics)validateLinkPrerequisites({c,assets,sourceMap},allRoutes);
    for(const page of pages)visit(page.tree,'element',node=>{
        try{
            const image=node.tagName==='img';if(!image&&node.tagName!=='a')return;
            const prop=image?'src':'href', value=node.properties[prop];
            const fail=reason=>{throw brokenLink(c,page,node,value,reason);};
            const unavailable=reason=>{
                const key=page.file+'\0'+value;
                if(image||!c.unavailableLinks.has(key))fail(reason);
                used.add(key);
                node.tagName='span';node.properties={className:['unavailable-link']};
                node.children.push({type:'text',value:' (not available in this version)'});
            };
            if(typeof value!=='string'||!value)fail('missing URL or removed by sanitizer');
            if(/[\\\u0000-\u0020]/.test(value))fail('invalid URL syntax');
            if(value.startsWith('//'))fail('protocol-relative URLs are not supported');
            // GFM uses percent-encoded labels as literal IDs. Both ends are
            // generated on this page and retain the sanitizer prefix even when
            // an authored GitHub heading happens to match the unprefixed ID.
            if(node.properties.dataFootnoteRef!==undefined||node.properties.dataFootnoteBackref!==undefined){
                const id='user-content-'+value.slice(1);
                if(!value.startsWith('#')||!page.ids.has(id))fail('generated footnote target not found');
                node.properties.href=href(c.base,page.route)+'#'+encodeURIComponent(id);
                return;
            }
            let pathname,fragment;
            if(/^[a-z][a-z\d+.-]*:/i.test(value)){
                if(image)fail('external images are not supported');
                let u;try{u=new URL(value);}catch{fail('invalid external URL');}
                if(!((/^https?:\/\/[^/?#]/i.test(value)&&['https:','http:'].includes(u.protocol)&&u.hostname)||u.protocol==='mailto:'))fail('unsupported or malformed external URL');
                try{pathname=githubPath(c.githubSource,u);if(pathname)fragment=decodeURIComponent(u.hash.slice(1));}catch{fail('invalid pinned source path or fragment');}
                if(!pathname){node.properties[prop]=u.href;return;}
            } else {
                if(climbsAboveSource(page.file,value))fail('path climbs above the source directory');
                let u;try{u=new URL(value,origin+'/'+page.file);}catch{fail('invalid local URL');}
                if(u.origin!==origin)fail('expected a local URL');
                if(u.search)fail('query strings are not supported in local links');
                if(/%2f|%5c/i.test(u.pathname))fail('encoded path separators are not supported');
                try{pathname=decodeURIComponent(u.pathname);fragment=decodeURIComponent(u.hash.slice(1));}catch{fail('invalid path or fragment encoding');}
            }
            const sourceRoute=c.githubSource?.localRoutes.get(pathname.slice(1));
            const dest=sourceMap.get(pathname)||routes.get(pathname)||(value.startsWith('/')?allRoutes.get(pathname):undefined)||allRoutes.get(sourceRoute);
            if(image){
                if(!assets.has(pathname))fail('image target not found');
                if(!imageTypes.test(pathname))fail('unsupported image type');
                if(fragment)fail('image fragments are not supported');
                node.properties[prop]=href(c.base,assets.get(pathname).route);return;
            }
            if(dest){
                let id='';
                if(fragment){
                    const prefixed='user-content-'+fragment;
                    if(dest.headingIds==='github'&&dest.ids.has(fragment))id=fragment;
                    else if(dest.ids.has(prefixed))id=prefixed;
                    // Preserve source slug lookup before accepting an exact emitted safe heading target.
                    else if(dest.safeHeadingTargets?.has(fragment))id=fragment;
                    else{unavailable('heading fragment not found in target page');return;}
                }
                node.properties[prop]=href(c.base,dest.route)+(id?'#'+encodeURIComponent(id):'');
                return;
            }
            if(assets.has(pathname)&&!fragment){const asset=assets.get(pathname);node.properties[prop]=href(c.base,asset.route);if(asset.download)node.properties.download=asset.download;return;}
            if(c.githubSource?.externalFiles.has(pathname.slice(1))){node.properties[prop]=sourceUrl(c.githubSource,pathname.slice(1),fragment);return;}
            unavailable(assets.has(pathname)&&fragment?'asset fragments are not supported':'page or asset target not found');
        }catch(error){
            if(!diagnostics||!isLinkDiagnostic(error))throw error;
            diagnostics.add(error);
        }
    });
    for(const key of c.unavailableLinks.keys())if(!used.has(key)){
        const value=c.unavailableLinks.get(key).href;
        const error=Error('Unused unavailable link: '+(diagnostics?diagnosticDestination(value):value));
        if(!diagnostics)throw error;
        diagnostics.defer(error);
    }
    return [...used].map(key=>({collection:c.label,commit:c.githubSource.commit,...c.unavailableLinks.get(key)}));
}
async function prepare(config,cwd,diagnostics) {
    const c=await normalizeConfig(config,cwd);
    const reserve=makeOutputReserve(), allRoutes=new Map(), collections=[];
    for(const name of ['_lume/site.css',marker,'.nojekyll','404.html','manifest.json','redirects.json'])reserve(name);
    if(c.sitemap)reserve('sitemap.xml');
    for(const collection of c.collections??[c]){
        const group=await collect(collection,reserve,watchMarkdown(config));
        const belongs=route=>{
            if(!c.collections)return;
            const owner=[...c.collections].sort((a,b)=>b.entry.length-a.entry.length).find(other=>route.toLowerCase().startsWith(other.entry.toLowerCase()));
            if(owner!==collection)throw Error('Route outside collection: '+route);
        };
        for(const [route,page] of group.routes){belongs(route);allRoutes.set(route,page);}
        for(const asset of group.assets.values())belongs(asset.route);
        collections.push(group);
    }
    linkTranslations(c.translations,collections);
    linkVersionTopics(c.versionTopics,collections);
    const themeAssets=new Map();
    for(const {c:collection} of collections){
        checkThemeTargets(collection.theme.links,allRoutes);
        for(const asset of [...collection.theme.css,...[collection.theme.logo,collection.theme.darkLogo,collection.theme.favicon].filter(Boolean)]){
            if(!themeAssets.has(asset.route)){reserve(asset.route.slice(1));themeAssets.set(asset.route,asset);}
        }
    }
    // Finish all graph prerequisites before the opt-in link-only pass.
    if(diagnostics)for(const group of collections)validateLinkPrerequisites(group,allRoutes);
    const unavailableLinks=collections.flatMap(group=>resolveLinks(group,allRoutes,diagnostics));
    diagnostics?.finish();
    for(const group of collections)for(const page of group.pages)if(page.titleFragment){
        // Move the validated references exactly once into the rendered title.
        // The canonical heading anchor and inserted aliases remain in place.
        const nodes=new Set(page.titleFragment);
        page.titleAnchor.children=page.titleAnchor.children.filter(node=>!nodes.has(node));
        page.titleHtml=stringify.stringify({type:'root',children:page.titleFragment});
    }
    const searches=[];
    for(const group of collections)if(group.c.search){
        const route=searchRoute(group.c);
        if(c.collections&&[...c.collections].sort((a,b)=>b.entry.length-a.entry.length).find(other=>route.toLowerCase().startsWith(other.entry.toLowerCase()))!==group.c)throw Error('Search route outside collection: '+route);
        reserve(route.slice(1)+'index.html');searches.push({route,asset:searchAsset(group.c.search,group.c.messages!==undefined,group.c.lang),html:await renderSearch(group.c,group.pages)});
    }
    for(const asset of new Set(searches.map(s=>s.asset)))reserve('_lume/'+asset+'.js');
    const redirects=resolveRedirects(c,allRoutes,reserve);
    const legacy=prepareLegacySpa(c,allRoutes,redirects,reserve);
    const pages=collections.flatMap(group=>group.pages);
    // Copy UI is a presentation enhancement, never part of Markdown or
    // trusted-demo HTML. Only reserve and emit its assets for actual pages.
    for(const {c:collection,pages:reading} of collections)if(collection.theme.copyCode)
        for(const page of reading)if(!page.trustedDemo)visit(page.tree,'element',node=>{
            if(node.tagName==='pre'&&node.children.some(child=>child.type==='element'&&child.tagName==='code'))page.copyCode=true;
        });
    if(pages.some(page=>page.copyCode)){reserve('_lume/copy-code.js');reserve('_lume/copy-code.css');}
    if(searches.length||pages.some(page=>page.copyCode)){reserve('_lume/lume.global.js');reserve('_lume/lume-license.txt');}
    const assets=collections.flatMap(group=>[...group.assets.values()]);
    const sitemap=c.sitemap?renderSitemap(c,collections):undefined;
    for(const group of collections){await preparePageLinks(group,allRoutes);await prepareHighlighting(group);}
    return {c,pages,assets,redirects,collections,unavailableLinks,themeAssets,searches,sitemap,legacy};
}
// Directory redirect pages use a script to preserve an incoming old fragment.
// Restrict CSP to that exact script; the meta refresh and link work without it.
function redirectPage(c,target){
    const [route,fragment='']=target.split('#');
    const json=v=>JSON.stringify(v).replace(/</g,'\\u003c');
    // Match legacyDestination for fixed aliases without changing ordinary redirects.
    const script=c.legacySpa&&fragment
        ? `location.replace(${json(target)});`
        : `location.replace(${json(route)}+(location.hash||${json(fragment?'#'+fragment:'')}));`;
    const hash=createHash('sha256').update(script).digest('base64');
    const locale=entryLocale(c),txt=messageText(locale,'pageMoved');
    const shell=locale.messages===undefined?renderDocument:parts=>localizedDocument(locale,parts);
    return shell({
        head:`<title>${txt}</title><meta name="robots" content="noindex"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; base-uri 'none'; form-action 'none'"><link rel="canonical" href="${escapeHtml(canonicalUrl(c.siteUrl,route))}"><script>${script}</script><meta http-equiv="refresh" content="0; url=${escapeHtml(target)}">`,
        body:`<main><h1${locale.messages===undefined?'':messageAttribute(locale,'pageMoved')}>${txt}</h1><a${locale.messages===undefined?'':messageAttribute(locale,'continue')} href="${escapeHtml(target)}">${messageText(locale,'continue')}</a></main>`
    });
}
// All recovery destinations are validated build routes, with the deployment
// base, never derived from the missing URL.
function notFoundPage(c){
    const locale=entryLocale(c),title=messageText(locale,'pageNotFound');
    const shellLocale=locale.messages===undefined?{lang:'en',dir:undefined}:locale;
    const shell=locale.messages===undefined?renderDocument:parts=>localizedDocument(locale,parts);
    const attr=key=>locale.messages===undefined?'':messageAttribute(locale,key);
    const anchor=(route,text,attributes='')=>'<a'+attributes+' href="'+escapeHtml(href(c.base,route))+'">'+text+'</a>';
    const search=locale.search?'<p>'+anchor(searchRoute(locale),messageText(locale,'search'),attr('search'))+'</p>':'';
    const choices=c.collections?.length>1
        ? '<nav aria-labelledby="lume-404-collections"><h2 id="lume-404-collections"'+attr('browse')+'>'+messageText(locale,'browse')+'</h2><ul>'+c.collections.map(group=>'<li>'+anchor(group.entry,escapeHtml(group.label),languageAttributes(group,shellLocale))+'</li>').join('')+'</ul></nav>':'';
    return shell({
        head:'<title>'+title+'</title><meta name="robots" content="noindex"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; base-uri \'none\'; form-action \'none\'">',
        body:'<main><h1'+attr('pageNotFound')+'>'+title+'</h1>'+anchor(c.entry,messageText(locale,'back'),attr('back'))+search+choices+'</main>'
    });
}
// Both delivery paths emit exactly the same shared files. Reading pages are
// rendered separately: build writes them, serve retains their known renderers.
async function emitShared({pages,assets,redirects,collections,themeAssets,searches,sitemap,legacy},c,write,copy){
    for(const asset of assets){if(asset.download)await write(asset.route.slice(1),asset.bytes);else await copy(asset.route.slice(1),asset.source);}
    for(const asset of themeAssets.values())await write(asset.route.slice(1),asset.bytes);
    for(const search of searches)await write(search.route.slice(1)+'index.html',search.html);
    for(const asset of new Set(searches.map(s=>s.asset))){
        const localized=asset.endsWith('-localized'),name=localized?asset.slice(0,-10):asset;
        await write('_lume/'+asset+'.js',searchClient(name,localized));
    }
    if(searches.length||pages.some(page=>page.copyCode)){
        await write('_lume/lume.global.js',await readFile(new URL('../vendor/lume-js/lume.global.js',import.meta.url)));
        await write('_lume/lume-license.txt',await readFile(new URL('../vendor/lume-js/LICENSE',import.meta.url)));
    }
    if(pages.some(page=>page.copyCode))for(const name of ['copy-code.js','copy-code.css'])
        await write('_lume/'+name,await readFile(fileURLToPath(new URL('./'+name,import.meta.url))));
    const stylesheet=await readFile(fileURLToPath(new URL('./theme.css',import.meta.url)));
    const styles=[stylesheet];
    if((c.collections??[c]).some(collection=>collection.callouts))styles.push(await readFile(fileURLToPath(new URL('./callouts.css',import.meta.url))));
    if(pages.some(page=>compactLanguageLinks(page.translations)))styles.push(await readFile(fileURLToPath(new URL('./languages.css',import.meta.url))));
    await write('_lume/site.css',styles.length===1?stylesheet:Buffer.concat(styles));
    await write('manifest.json',JSON.stringify(collections.flatMap(group=>group.pages.map(({route,title,headings,description})=>({route,title,headings,...(description?{description}:{}),...(group.c.label?{collection:group.c.label}:{})}))),null,2)+'\n');
    if(redirects.length){
        await write('redirects.json',JSON.stringify(Object.fromEntries(redirects),null,2)+'\n');
        for(const [from,target] of redirects)await write(from.slice(1)+'index.html',redirectPage(c,target));
    }
    if(sitemap!==undefined)await write('sitemap.xml',sitemap);
    await write('.nojekyll','');await write(marker,markerText);
    if(legacy){
        if(!legacy.hasHome)await write('index.html',await legacyFallback(c,legacy.script));
        await write('404.html',await legacyFallback(c,legacy.script,{missing:true}));
    }else await write('404.html',await notFoundPage(c));
}
export async function check(config={},cwd=process.cwd(),options) {
    const {pages,assets,unavailableLinks,themeAssets}=await prepare(config,cwd,checkDiagnostics(options));
    return {pages:pages.length,assets:assets.length+themeAssets.size,...(unavailableLinks.length?{unavailableLinks}:{})};
}
export async function build(config={},cwd=process.cwd()) {
    const c = await normalizeConfig(config,cwd);
    const lock = path.join(c.root,'.lume-build-lock');
    try { await mkdir(lock); }
    catch(e) {
        if(e.code==='EEXIST') throw Object.assign(new Error('Another build is running; if interrupted, check that no build is running before removing '+lock),{code:'LUME_BUILD_BUSY'});
        throw e;
    }
    let stage;
    try {
        const old = await ownedOutput(c.outDir);
        const prepared=await prepare(config,cwd);
        const {pages,assets,collections,unavailableLinks,themeAssets,legacy}=prepared;
        stage = await mkdtemp(path.join(c.root,'.lume-stage-'));
        const write = async(f,data) => {
            const dest = path.join(stage,f);
            await mkdir(path.dirname(dest),{recursive:true});
            await writeFile(dest,data);
        };
        for(const group of collections)for(const page of group.pages)await write(page.route.slice(1)+'index.html',await layout(group.c,page,group.pages,collections,page.route==='/'?legacy?.script:undefined));
        await emitShared(prepared,c,write,async(f,source)=>{
            const dest=path.join(stage,f);
            await mkdir(path.dirname(dest),{recursive:true});
            await copyFile(source,dest);
        });
        // Staging remains private until the static site is complete.
        await chmod(stage,0o755);
        await replaceOutput(c.root,c.outDir,stage,old);
        stage=undefined;
        return {pages:pages.length,assets:assets.length+themeAssets.size,outDir:c.outDir,...(unavailableLinks.length?{unavailableLinks}:{})};
    } finally {
        try { if(stage) await rm(stage,{recursive:true,force:true}); }
        finally { await rmdir(lock); }
    }
}

// Optional loopback Node delivery. Prepare and validate before listening;
// source files, theme hooks and asset IO are not request-time capabilities.
export async function serve(config={},cwd=process.cwd(),options={}){
    if(!options||typeof options!=='object'||Array.isArray(options)||Object.keys(options).some(key=>key!=='port'&&key!=='prerender'))
        throw Error('serve options accept only port and prerender');
    const port=options.port===undefined?4173:options.port;
    if(!Number.isInteger(port)||port<0||port>65535)throw Error('Invalid port');
    const requested=options.prerender===undefined?[]:options.prerender;
    if(!Array.isArray(requested)||[...requested].some(route=>typeof route!=='string'))throw Error('prerender must list exact reading routes');
    const prerender=new Set(requested);
    if(prerender.size!==requested.length)throw Error('Duplicate prerender route');
    const prepared=await prepare(config,cwd);
    const {c,pages,assets,collections,themeAssets,unavailableLinks,legacy}=prepared;
    const known=new Set(pages.map(page=>page.route));
    for(const route of prerender)if(!known.has(route))throw Error('Unknown prerender reading route: '+JSON.stringify(route));
    const files=new Map();
    for(const group of collections)for(const page of group.pages){
        const render=()=>Buffer.from(layout(group.c,page,group.pages,collections,page.route==='/'?legacy?.script:undefined));
        files.set(page.route.slice(1)+'index.html',prerender.has(page.route)?render():render);
    }
    const write=async(file,data)=>{
        if(file!==marker&&file!=='.nojekyll')files.set(file,Buffer.from(data));
    };
    await emitShared(prepared,c,write,async(file,source)=>write(file,await readFile(source)));
    const {listenDocs}=await import('./serve.js');
    const handle=await listenDocs({base:c.base,entry:c.entry,files,port});
    return {...handle,pages:pages.length,assets:assets.length+themeAssets.size,...(unavailableLinks.length?{unavailableLinks}:{})};
}
