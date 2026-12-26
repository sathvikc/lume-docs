// Compare real current browser observations with the approved 0.38.1 receipt.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const [versioned,localized]=process.argv.slice(2);
const old=JSON.parse(await readFile(new URL('../search-history/results.json',import.meta.url),'utf8'));
const cases=[...JSON.parse(await readFile(versioned,'utf8')),...JSON.parse(await readFile(localized,'utf8'))];
assert.equal(cases.length,old.cases);
const rows=[];
for(const c of cases){
 const prior=old.rows.find(p=>p.base===c.base&&p.mode===c.mode&&p.cold===c.cold);
 assert.ok(prior);assert.equal(c.q,prior.query);assert.equal(c.initial.count,prior.initial);
 assert.equal(c.typed.count,prior.matched);assert.equal(c.typed.first,prior.first);assert.equal(c.typed.hash,prior.hash);assert.equal(c.typed.status,prior.status);
 for(const key of ['back','again','reload','pointerBack']){
  const r=c[key];assert.equal(r.q,c.q);assert.equal(r.hash,c.typed.hash);assert.equal(r.status,c.typed.status);assert.equal(r.href,c.initial.href);
 }
 if(!c.mouse){assert.equal(c.back.focus,c.typed.first);assert.equal(c.again.focus,c.typed.first);}
 for(const key of ['clear','edited','afterEdit','otherEntry','deep'])assert.equal(c[key].entry,null);
 rows.push({base:c.base,mode:c.mode,cold:c.cold,query:c.q,initial:c.initial.count,matched:c.typed.count,first:c.typed.first,hash:c.typed.hash,status:c.typed.status,restored:4,keyboard:!c.mouse,persisted:['back','again','pointerBack'].filter(k=>c[k].persisted).length});
}
console.log(JSON.stringify({cases:rows.length,restored:rows.reduce((s,x)=>s+x.restored,0),keyboardCases:rows.filter(x=>x.keyboard).length,persisted:rows.reduce((s,x)=>s+x.persisted,0),rows},null,2));
