// Disposable installed-package experiment, not a released implementation.
// Run in a copied package; the exact baseline remains untouched.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const pkg=path.resolve(process.argv[2]),file=path.join(pkg,'src/search-client.js');
let text=await readFile(file,'utf8');
const old='export function rankSearch(entries,value,body,segmentTerms){',next='export function rankSearch(entries,value,body,segmentTerms,arabic=false){';assert.ok(text.includes(old));text=text.replace(old,next);
const end='    return result;\n}\nexport function searchStatus';
const finish=String.raw`    if(query&&result.count===0&&arabic&&/[\u0621-\u064A]/.test(query)){
        const fold=s=>s.replace(/[\u064B-\u0652\u0670]/g,'');
        const folded=fold(query);
        if(folded.trim())return rankSearch(entries.map(e=>({...e,text:fold(e.text),direct:fold(e.direct),blocks:e.blocks.map(fold)})),folded,body);
    }
    return result;
}
export function searchStatus`;
assert.ok(text.includes(end));text=text.replace(end,finish);
const call='rankSearch(entries,query,body,segmentTerms)',callNext=String.raw`rankSearch(entries,query,body,segmentTerms,words&&/^ar(?:-|$)/i.test(list.getAttribute('data-locale')||''))`;
assert.ok(text.includes(call));text=text.replace(call,callNext);
await writeFile(file,text);
