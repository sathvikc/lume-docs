// Actual emitted title lookup vs frozen experimental prose block lookup in
// a Node DOM model populated from sanitized generated HTML. Not a browser.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import {performance} from 'node:perf_hooks';
import vm from 'node:vm';
const [out,base,corpus,split,parser,mode='baseline']=process.argv.slice(2);
if(!out||!base||!['release','ssr'].includes(corpus)||!['dev','confirm'].includes(split)||!parser||!['baseline','candidate','installed'].includes(mode))throw Error('Usage: probe.mjs <out> <base> <release|ssr> <dev|confirm> <parse5 module> [baseline|candidate|installed]');
const {parse}=await import(pathToFileURL(resolve(parser)).href);
const questions=JSON.parse(readFileSync(new URL('queries.json',import.meta.url)));
const files=dir=>readdirSync(dir).flatMap(f=>{const p=join(dir,f);return statSync(p).isDirectory()?files(p):[p]});
const walk=(n,p)=>{if(p(n))return n;for(const c of n.childNodes??[]){const a=walk(c,p);if(a)return a;}};
const attr=(n,k)=>n?.attrs?.find(a=>a.name===k)?.value;
const text=n=>n.nodeName==='#text'?n.value:(n.childNodes??[]).map(text).join('');
const findId=(doc,id)=>walk(doc,n=>attr(n,'id')===id);
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const sizes=b=>({bytes:Buffer.byteLength(b),gzipBytes:gzipSync(b).length});
const docs=new Map(),scopes={};
const emitted=readFileSync(join(out,mode==='installed'?'_lume/search-body.js':'_lume/search.js'),'utf8');
const script=mode==='candidate'?readFileSync(new URL('candidate.js',import.meta.url),'utf8'):mode==='installed'?readFileSync(join(out,'_lume/search-body.js'),'utf8'):emitted;
function articleBlocks(article){
    let section='';
    const sections=new Map([['',[]]]);
    const isBlock=n=>['p','li','tr','summary','dt','dd'].includes(n.tagName);
    const containsBlock=n=>(n.childNodes??[]).some(c=>isBlock(c)||containsBlock(c));
    function take(n){
        if(['pre','script','style','template','iframe'].includes(n.tagName))return;
        if(/^h[1-6]$/.test(n.tagName)&&attr(n,'id')){section=attr(n,'id');if(!sections.has(section))sections.set(section,[]);return;}
        if(isBlock(n)&&!containsBlock(n)){
            const value=text(n).replace(/\s+/g,' ').trim();
            if(value)sections.get(section).push(value);
            return;
        }
        for(const c of n.childNodes??[])take(c);
    }
    take(article);
    return sections;
}
for(const file of files(out).filter(p=>p.endsWith('/_search/index.html'))){
    const raw=readFileSync(file,'utf8'),doc=parse(raw),scope='/'+file.slice(resolve(out).length+1).replace('_search/index.html','');
    const entries=findId(doc,'search-results').childNodes.filter(n=>n.tagName==='li').map((row,i)=>{
        const a=walk(row,n=>n.tagName==='a'),span=walk(a,n=>n.tagName==='span'),heading=span?text(span).replace(/^› /,''):'';
        const title=a.childNodes.filter(c=>c!==span).map(text).join('').trim();
        const href=attr(a,'href'),url=new URL(href,'https://local.example.invalid');
        assert.ok(url.origin==='https://local.example.invalid'&&url.pathname.startsWith(base.slice(0,-1)+scope),'out of scope: '+href);
        const dest=join(out,url.pathname.slice(base.length),'index.html');
        if(!docs.has(dest)){
            const tree=parse(readFileSync(dest,'utf8')),article=walk(tree,n=>n.tagName==='article');
            assert.ok(article,dest);docs.set(dest,{tree,sections:articleBlocks(article)});
        }
        const fragment=url.hash?decodeURIComponent(url.hash.slice(1)):'';
        if(fragment)assert.ok(findId(docs.get(dest).tree,fragment),href);
        const blockData=mode==='installed'?(attr(row,'data-body')||'[]'):JSON.stringify(docs.get(dest).sections.get(fragment)??[]);
        return {i,title,heading,relative:url.pathname.slice((base.slice(0,-1)+scope).length),hash:url.hash,textContent:text(row),href,blockData};
    });
    const augmented=mode==='candidate'?raw.replace(/<li><a href=/g,((count=0)=>()=>'<li data-body="'+esc(entries[count++].blockData)+'"><a href=')()):raw;
    scopes[scope]={entries,...sizes(raw),augmented:sizes(augmented)};
}
const inventory=Object.fromEntries(Object.entries(scopes).map(([scope,{entries,bytes,gzipBytes,augmented}])=>[scope,{rows:entries.length,bytes,gzipBytes,augmented}]));
const result=[];
for(const q of questions.filter(q=>q.split===split&&q.corpus===corpus)){
    const entries=scopes[q.scope]?.entries;assert.ok(entries,q.scope);
    const rows=entries.map(e=>({...e,hidden:false,querySelector(s){if(s==='span')return e.heading?{textContent:'› '+e.heading}:null;return null;},getAttribute(s){return s==='data-body'?e.blockData:null;}}));
    const input={value:'',addEventListener(_,fn){this.filter=fn;},focus(){this.focused=true;}},clear={addEventListener(_,fn){this.click=fn;}},status={textContent:''},controls={hidden:true};
    const list={children:[...rows],append(...items){for(const item of items){this.children=this.children.filter(r=>r!==item);this.children.push(item);}}};
    const document={getElementById:id=>({'search-controls':controls,'search-query':input,'search-status':status,'search-results':list,'search-clear':clear})[id]};
    vm.runInNewContext(script,{document});
    input.value=q.q;input.filter();
    const hits=list.children.filter(r=>!r.hidden);
    const matched=r=>q.targets.some(([route,heading])=>r.relative===route&&(!heading||r.heading===heading));
    const index=hits.findIndex(matched);
    if(q.targets.length)assert.ok(rows.some(matched),'Missing judged destination: '+q.id);
    clear.click();assert.equal(list.children.filter(r=>!r.hidden).length,rows.length);
    assert.deepEqual(list.children.map(r=>r.i),rows.map(r=>r.i));assert.ok(input.focused);
    const timings=[];for(let i=0;i<20;i++){input.value=q.q;const t=performance.now();input.filter();timings.push(performance.now()-t);clear.click();}
    timings.sort((a,b)=>a-b);
    result.push({...q,count:hits.length,rank:index<0?null:index+1,first:hits.slice(0,5).map(({title,heading,relative,hash})=>({title,heading,relative,hash})),queryMedianMs:timings[10]});
}
console.log(JSON.stringify({mode,corpus,base,split,inventory,script:sizes(script),uniquePages:docs.size,result},null,2));
