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

// The renderer serializes the validated locale attributes itself.
export function localizedDocument(c,parts){
    return renderDocument({...parts,lang:c.lang,htmlAttrs:c.dir===undefined?undefined:{dir:c.dir}});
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
