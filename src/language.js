import { renderDocument } from '../vendor/ssr/src/core/render.js';

// Use the built-in locale parser rather than accepting arbitrary HTML text.
export function normalizeLanguage(lang,dir){
    if(lang!==undefined){
        if(typeof lang!=='string'||!lang.trim())throw Error('lang must be a language tag such as en, fr-CA or ar');
        try{[lang]=Intl.getCanonicalLocales(lang);}
        catch{throw Error('lang must be a language tag such as en, fr-CA or ar');}
    }
    if(dir!==undefined&&dir!=='ltr'&&dir!=='rtl')throw Error('dir must be ltr or rtl');
    return {lang:lang??'en',dir};
}

// The pinned renderer owns the document shell and supports lang but not dir.
// Only extend its opening tag; do not modify the vendor closure or body.
export function localizedDocument(c,parts){
    const html=renderDocument({...parts,lang:c.lang});
    return c.dir===undefined?html:html.replace(/^(<!DOCTYPE html>\n<html lang="[^"]+")>/,(_,opening)=>opening+' dir="'+c.dir+'">');
}
// Mark generated English text only when its surrounding language or direction differs.
export function englishLabelProperties(c){
    return c.lang.split('-')[0]!=='en'||c.dir==='rtl'?{lang:'en',dir:'ltr'}:{};
}
export function englishAttribute(c){return englishLabelProperties(c).lang?' lang="en" dir="ltr"':'';}
export function languageAttributes(c,parent){
    return (c.lang===parent.lang?'':' lang="'+c.lang+'"')+
        (c.dir===parent.dir?'':' dir="'+(c.dir??'ltr')+'"');
}
