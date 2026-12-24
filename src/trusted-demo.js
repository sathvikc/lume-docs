import {createHash} from 'node:crypto';
import {escapeHtml as esc} from '../vendor/ssr/src/core/utils.js';

// This accepts trusted executable configuration, not uploaded content or
// Markdown. These checks reject accidental document/closing-tag mistakes;
// they do not sanitize hostile JavaScript or HTML.
export function normalizeTrustedDemo(value){
    if(value===undefined)return undefined;
    const keys=['title','markup','stylesheet','script'];
    if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==keys.length||
        keys.some(key=>!Object.hasOwn(value,key)||typeof value[key]!=='string'||!value[key].trim()||value[key].includes('\0')))
        throw Error('trustedDemo requires title, markup, stylesheet and script strings');
    const demo=Object.fromEntries(keys.map(key=>[key,value[key].replace(/\r\n?/g,'\n')]));
    if(Buffer.byteLength(JSON.stringify(demo))>1024*1024||
        /<\/?(?:html|head|body|script|style|base|meta|link|iframe|object|embed)\b/i.test(demo.markup)||
        /<\/script/i.test(demo.script)||/<\/style|@import|url\s*\(/i.test(demo.stylesheet))
        throw Error('trustedDemo contains unsupported markup or exceeds 1 MiB');
    return demo;
}

function policy(demo,parent){
    const hash=createHash('sha256').update(demo.script).digest('base64');
    return "default-src 'none'; script-src 'sha256-"+hash+"'; style-src "+(parent?"'self' ":"")+
        "'unsafe-inline'; connect-src 'none'; img-src "+(parent?"'self'":"'none'")+
        "; font-src 'none'; object-src 'none'; worker-src 'none'; base-uri 'none'; form-action 'none'; frame-src "+(parent?"'self'":"'none'");
}

export const demoPolicy=demo=>'<meta http-equiv="Content-Security-Policy" content="'+esc(policy(demo,true))+'">';
export function demoFrame(demo){
    const child='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+
        esc(policy(demo,false))+'"><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+demo.stylesheet+
        '</style></head><body>'+demo.markup+'<script>'+demo.script+'</script></body></html>';
    return '<iframe title="'+esc(demo.title)+'" sandbox="allow-scripts" referrerpolicy="no-referrer" style="width:100%;height:42rem;border:1px solid currentColor;box-sizing:border-box" srcdoc="'+esc(child)+'"></iframe>';
}
