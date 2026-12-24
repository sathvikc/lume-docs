// Execute generated search.js against the actual generated HTML's text/links.
// A minimal DOM model, not a browser or accessibility/paint measurement.
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import {performance} from 'node:perf_hooks';
import vm from 'node:vm';
const [out,base,split,parser,override]=process.argv.slice(2);
if(!out||!base||!['dev','confirm','inventory'].includes(split)||!parser)throw Error('Usage: node probe.mjs <generated output> <base> <dev|confirm|inventory> <parse5 index.mjs/js> [candidate search.js]');
const {parse}=await import(pathToFileURL(resolve(parser)).href);
const questions=JSON.parse(readFileSync(new URL('queries.json',import.meta.url),'utf8'));
const files=dir=>readdirSync(dir).flatMap(f=>{const p=join(dir,f);return statSync(p).isDirectory()?files(p):[p]});
const walk=(n,p)=>{if(p(n))return n;for(const c of n.childNodes??[]){const a=walk(c,p);if(a)return a;}};
const attr=(n,k)=>n?.attrs?.find(a=>a.name===k)?.value;
const text=n=>(n.nodeName==='#text'?n.value:(n.childNodes??[]).map(text).join(''));
const findId=(doc,id)=>walk(doc,n=>attr(n,'id')===id);
const sizes=b=>({bytes:Buffer.byteLength(b),gzipBytes:gzipSync(b).length});
const emitted=readFileSync(join(out,'_lume/search.js'),'utf8');
const script=override?readFileSync(override,'utf8'):emitted;
const routes={};
const anchors=new Map();
for(const file of files(out).filter(p=>p.endsWith('/_search/index.html'))){
    const raw=readFileSync(file,'utf8'), doc=parse(raw);
    const scope='/'+file.slice(resolve(out).length+1).replace('_search/index.html','');
    const entries=findId(doc,'search-results').childNodes.filter(n=>n.tagName==='li').map((row,i)=>{
        const a=walk(row,n=>n.tagName==='a'),span=walk(a,n=>n.tagName==='span');
        const heading=span?text(span).replace(/^› /,''):'';
        const title=a.childNodes.filter(c=>c!==span).map(text).join('').trim();
        const href=attr(a,'href'),url=new URL(href,'https://local.example.invalid');
        assert.ok(url.origin==='https://local.example.invalid'&&url.pathname.startsWith(base.slice(0,-1)+scope),'out of scope: '+href);
        const dest=join(out,url.pathname.slice(base.length),'index.html');
        if(!anchors.has(dest)){
            const d=parse(readFileSync(dest,'utf8'));
            const ids=new Set(); const collect=n=>{if(attr(n,'id'))ids.add(attr(n,'id'));for(const c of n.childNodes??[])collect(c);};
            collect(d); anchors.set(dest,ids);
        }
        if(url.hash)assert.ok(anchors.get(dest).has(decodeURIComponent(url.hash.slice(1))), 'missing anchor: '+href);
        return {i,title,heading,relative:url.pathname.slice((base.slice(0,-1)+scope).length),hash:url.hash,textContent:text(row),href};
    });
    routes[scope]={entries,...sizes(raw)};
}
const inventory=Object.fromEntries(Object.entries(routes).map(([scope,{entries,bytes,gzipBytes}])=>[scope,{rows:entries.length,bytes,gzipBytes}]));
if(split==='inventory'){console.log(JSON.stringify({inventory,client:sizes(emitted),uniquePages:anchors.size},null,2));process.exit();}
const result=[];
for(const q of questions.filter(q=>q.split===split)){
    assert.ok(routes[q.scope],q.scope);
    const entries=routes[q.scope].entries;
    const rows=entries.map(e=>({...e,hidden:false,querySelector(s){if(s==='span')return e.heading?{textContent:'› '+e.heading}:null;if(s==='a')return {textContent:e.textContent,firstChild:{textContent:e.title}};return null;}}));
    const input={value:'',addEventListener(_,fn){this.filter=fn;},focus(){}};
    const clear={addEventListener(_,fn){this.click=fn;}};
    const list={children:[...rows],append(...items){for(const item of items){if(item.children){this.append(...item.children);continue;}this.children=this.children.filter(r=>r!==item);this.children.push(item);}},appendChild(item){this.append(item);return item;}};
    const status={textContent:''},controls={hidden:true};
    const document={getElementById:id=>({'search-controls':controls,'search-query':input,'search-status':status,'search-results':list,'search-clear':clear})[id],createDocumentFragment:()=>({children:[],append(...items){this.children.push(...items);},appendChild(item){this.children.push(item);return item;}})};
    vm.runInNewContext(script,{document});
    input.value=q.q;input.filter();
    const hits=list.children.filter(r=>!r.hidden);
    const matched=r=>q.targets.some(([route,heading])=>r.relative===route&&(!heading||r.heading===heading));
    const index=hits.findIndex(matched);
    assert.equal(status.textContent,hits.length?hits.length+' entries':'No matching titles or headings');
    clear.click();assert.equal(list.children.filter(r=>!r.hidden).length,rows.length);
    assert.deepEqual(list.children.map(r=>r.i),rows.map(r=>r.i),'clear did not restore original list order');
    const times=[];
    for(let i=0;i<40;i++){input.value=q.q;const s=performance.now();input.filter();times.push(performance.now()-s);clear.click();}
    times.sort((a,b)=>a-b);
    result.push({id:q.id,kind:q.kind,scope:q.scope,q:q.q,targets:q.targets,count:hits.length,rank:index<0?null:index+1,first: hits.slice(0,5).map(r=>({title:r.title,heading:r.heading,relative:r.relative,hash:r.hash})),queryMedianMs:times[20],queryP95Ms:times[37]});
}
console.log(JSON.stringify({split,base,inventory,client:sizes(script),uniquePages:anchors.size,result},null,2));
