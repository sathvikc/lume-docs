// Compare complete ordered result/hide hashes and status, not just hit counts.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const [baseline,final,baselineLocales,finalLocales]=process.argv.slice(2);
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const old=[...await read(baseline),...await read(baselineLocales)];
const current=[...await read(final),...await read(finalLocales)];
assert.equal(old.length,32);assert.equal(current.length,old.length);
const rows=[];
for(let i=0;i<old.length;i++){
    const a=old[i],b=current[i];
    for(const k of ['cold','base','route','mode','q','mouse'])assert.equal(a[k],b[k]);
    for(const field of ['initial','typed','clear','edited','afterEdit','otherEntry','deep']){
        for(const k of ['q','count','hash','status','href','length'])assert.equal(a[field][k],b[field][k],b.mode+' '+field+' '+k);
    }
    let baselineRestored=0,candidateRestored=0;
    for(const field of ['back','again','reload','pointerBack']){
        if(a[field].q===a.q&&a[field].hash===a.typed.hash)baselineRestored++;
        assert.equal(b[field].q,b.q,b.mode+' '+field);
        assert.equal(b[field].hash,b.typed.hash,b.mode+' '+field);
        assert.equal(b[field].status,b.typed.status,b.mode+' '+field);candidateRestored++;
        assert.equal(b[field].length,a[field].length);
        assert.equal(b[field].href,b.initial.href);
    }
    if(!b.mouse){assert.equal(b.back.focus,b.typed.first);assert.equal(b.again.focus,b.typed.first);}
    assert.equal(b.pointerBack.entry.lumeDocsSearch.link,undefined);
    assert.equal(b.typed.entry,null);assert.equal(b.clear.entry,null);
    assert.equal(b.edited.entry,null);assert.equal(b.afterEdit.entry,null);
    const persisted=['back','again','pointerBack'].filter(k=>b[k].persisted).length;
    rows.push({base:b.base,mode:b.mode,cold:b.cold,query:b.q,initial:b.initial.count,
        matched:b.typed.count,first:b.typed.first,hash:b.typed.hash,status:b.typed.status,
        baselineRestored,candidateRestored,keyboard:!b.mouse,persisted});
}
console.log(JSON.stringify({cases:rows.length,baselineRestored:rows.reduce((n,r)=>n+r.baselineRestored,0),
    candidateRestored:rows.reduce((n,r)=>n+r.candidateRestored,0),
    keyboardCases:rows.filter(r=>r.keyboard).length,persisted:rows.reduce((n,r)=>n+r.persisted,0),rows},null,2));
