import {escapeHtml as esc} from '../vendor/ssr/src/core/utils.js';
import {englishAttribute,englishLabelProperties} from './language.js';

// These are plain text, not templates that execute code. A caller may copy
// this frozen dictionary or supply just the keys they want to translate.
export const defaultMessages=Object.freeze({
    skip:'Skip to content',search:'Search',source:'View source on GitHub',browse:'Browse documentation',outline:'On this page',
    documentation:'Documentation',versions:'Documentation versions',languages:'Languages',siteLinks:'Site links',pageLinks:'Page links',pager:'Page navigation',previousPage:'← {title}',nextPage:'{title} →',introduction:'(introduction)',
    copyCode:'Copy code',codeCopied:'Copied',copyFailed:'Could not copy. Select the code manually.',
    footnotes:'Footnotes',footnoteBack:'Back to reference {count}',
    calloutNote:'Note',calloutTip:'Tip',calloutImportant:'Important',calloutWarning:'Warning',calloutCaution:'Caution',
    searchBack:'← Back to documentation',searchTitle:'Search | {title}',searchHeading:'Search {title}',
    searchHelp:'Find page titles and section headings in this documentation. Browse the full list below; filtering is available when JavaScript is enabled.',
    searchVersionHelp:'Find page titles and section headings in this version. Browse the full list below; filtering is available when JavaScript is enabled.',
    searchBodyHelp:'Find page titles and section headings, plus prose within sections in this documentation. Browse the full list below; filtering is available when JavaScript is enabled.',
    searchBodyVersionHelp:'Find page titles and section headings, plus prose within sections in this version. Browse the full list below; filtering is available when JavaScript is enabled.',
    searchInput:'Search titles and headings',searchBodyInput:'Search titles and headings, plus prose',searchClear:'Clear',
    searchCount:'{count} entries',searchEmpty:'No matching titles or headings',searchBodyEmpty:'No matching titles, headings or prose',
    pageNotFound:'Page not found',pageMoved:'Page moved',continue:'Continue to documentation',back:'Back to documentation'
});
const tokens={previousPage:'{title}',nextPage:'{title}',searchTitle:'{title}',searchHeading:'{title}',searchCount:'{count}',footnoteBack:'{count}'};
export function normalizeMessages(input){
    if(input===undefined)return undefined;
    if(!input||typeof input!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(input)))throw Error('messages must be a plain object');
    const result=Object.create(null);
    for(const key of Reflect.ownKeys(input)){
        if(typeof key!=='string'||!Object.hasOwn(defaultMessages,key))throw Error('Unknown message: '+String(key));
        const d=Object.getOwnPropertyDescriptor(input,key),value=d.value;
        if(!d.enumerable||typeof value!=='string'||!value.trim()||value.length>2048||/[\u0000-\u001f\u007f]/.test(value))throw Error('Message '+key+' must be nonempty plain text at most 2048 characters');
        const expected=tokens[key];
        const placeholders=value.match(/\{[^{}]*\}/g)??[];
        if(expected?(placeholders.length!==1||placeholders[0]!==expected):placeholders.length)throw Error('Message '+key+(expected?' must contain '+expected+' exactly once':' cannot contain placeholders'));
        result[key]=value;
    }
    return Object.freeze(result);
}
export function hasMessage(c,key){return c.messages!==undefined&&Object.hasOwn(c.messages,key);}
export function message(c,key){return hasMessage(c,key)?c.messages[key]:defaultMessages[key];}
export function messageProperties(c,key){return hasMessage(c,key)?{}:englishLabelProperties(c);}
export function messageAttribute(c,key){return hasMessage(c,key)?'':englishAttribute(c);}
export function messageText(c,key){return esc(message(c,key));}
export function messageTemplate(c,key,token,value){return message(c,key).replace(token,()=>String(value));}
// Search heading includes an author-provided title. Only the fixed fallback
// fragments receive English metadata, not the translated collection title.
export function headingTemplate(c,key,title){
    const parts=message(c,key).split('{title}'),attr=messageAttribute(c,key);
    const fixed=text=>text?(attr?`<span${attr}>${esc(text)}</span>`:esc(text)):'';
    return fixed(parts[0])+esc(title)+fixed(parts[1]);
}
export function statusLocale(c,key){return hasMessage(c,key)?{lang:c.lang,dir:c.dir??'ltr'}:{lang:'en',dir:'ltr'};}
export function entryLocale(c){return c.collections?.find(item=>item.entry===c.entry)??c;}
