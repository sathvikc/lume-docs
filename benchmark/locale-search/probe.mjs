// Pinned translated documentation, actual output, and a small Node DOM model.
// This is not browser performance or an accessibility test.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,readdirSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import {performance} from 'node:perf_hooks';
import vm from 'node:vm';
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import {visit} from 'unist-util-visit';
const [cli,parser,mode='baseline',base='/']=process.argv.slice(2);
assert.ok(cli&&parser&&['baseline','candidate','installed','fallback'].includes(mode)&&['/','/project/'].includes(base));
const {parse}=await import(pathToFileURL(resolve(parser)));
const q=JSON.parse(readFileSync(new URL('queries.json',import.meta.url)));
const root=mkdtempSync(join(tmpdir(),'lume-locales-search-'));
const sources=[
 {lang:'ja',repo:'rust-lang-ja/book-ja',ref:'5092e5395bf32a65b277c3b1cc1a81ba288c7d46',prefix:'src/',label:'日本語',licenses:['3a391344f2f79d997ee0b02a1d671bc5b2bb5064','26d5dccd989dab1bd0931a298678573bf7ec7643'],pages:[
 ['cargo','ch01-03-hello-cargo.md','d925594f21f63005c6b44373e465fad401d8c936'],
 ['variables','ch03-01-variables-and-mutability.md','0172e9a56720023c5de55f6bd116887a7cb24589'],
 ['types','ch03-02-data-types.md','7d8f93849f837b19e021fcfdbe26d4e3cc7a5395'],
 ['functions','ch03-03-how-functions-work.md','a15a56588acdebe9ffd9a34b334b1396214b2ef1'],
 ['ownership','ch04-01-what-is-ownership.md','5c1f8c6bde0807da8ec1980accec0c4aba1670d8'],
 ['borrowing','ch04-02-references-and-borrowing.md','04fef7157da52d4d87564525ebbcf112ed181b3f']]},
 {lang:'fr',repo:'jimskapt/rust-book-fr',ref:'42bfcc8ccea02a1272e5fda936dd593b88361b80',prefix:'FRENCH/src/',label:'Français',licenses:['16fe87b06e802f094b3fbb0894b137bca2b16ef1','25597d5838fa4cd7ff5c3c2bb1d1b4c3731eda7f'],pages:[
 ['index','ch01-02-hello-world.md','eb663f8a994ac10d3e01e6236d63d48e686061dc'],['cargo','ch01-03-hello-cargo.md','2cf3157b08b8268e462b158a0e4bdd7f4be4d8c4']]},
 {lang:'ar',repo:'Khaled-Ghallab/book-rust-ar',ref:'f01222ab7c286f478053bd39b762f3c8603e85f3',prefix:'src/',label:'العربية',licenses:['38634daab005dcffd47d8a68bd958c809fe2b59a','25597d5838fa4cd7ff5c3c2bb1d1b4c3731eda7f'],pages:[
 ['index','ch01-02-hello-world.md','219bcefab3ba95fb6f5ea5d9dec73ef5409a8445'],['cargo','ch01-03-hello-cargo.md','4794305866818e6d6bc19db89eaff92c9a41f36f']]}
];
const parserMd=unified().use(remarkParse).use(remarkGfm);
const sourceUrl=(s,f)=>'https://github.com/'+s.repo+'/blob/'+s.ref+'/'+f;
function pinned(s,f,sha){
 const local=s.lang==='ja'?process.env.LUME_JA_ROOT:process.env.LUME_LANG_ROOT;
 const bytes=local?readFileSync(join(local,s.lang==='ja'?f:join(s.lang,f.split('/').at(-1)))):execFileSync('curl',['-fsSL','--max-time','60','https://raw.githubusercontent.com/'+s.repo+'/'+s.ref+'/'+f],{maxBuffer:2*1024*1024});
 assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),sha,f);
 return bytes.toString('utf8');
}
function adapt(s,input,file){
 const tree=parserMd.parse(input),edits=[];
 const code=t=>{const rows=[];visit(t,'code',n=>rows.push([n.lang,n.meta,n.value]));return rows;};
 visit(tree,['link','definition'],n=>{
  if(!n.url||n.url.startsWith('#')||/^[a-z][a-z\d+.-]*:/i.test(n.url))return;
  const u=new URL(n.url,'https://source.invalid/');assert.equal(u.origin,'https://source.invalid');
  const name=decodeURIComponent(u.pathname.slice(1));assert.match(name,/^[a-z0-9-]+\.(html|md)$/);
  const start=n.position.start.offset,end=n.position.end.offset,at=input.slice(start,end).lastIndexOf(n.url);assert.ok(at>=0);
  edits.push([start+at,start+at+n.url.length,sourceUrl(s,s.prefix+name.replace(/\.html$/,'.md'))]);
 });
 let text=input;
 for(const [start,end,value] of edits.sort((a,b)=>b[0]-a[0]))text=text.slice(0,start)+value+text.slice(end);
 text+='\n\n---\n\n[Source '+s.label+']('+sourceUrl(s,s.prefix+file)+') · [MIT]('+sourceUrl(s,'LICENSE-MIT')+') · [Apache-2.0]('+sourceUrl(s,'LICENSE-APACHE')+')\n';
 assert.deepEqual(code(parserMd.parse(text)),code(tree));
 const title=tree.children.find(n=>n.type==='heading')?.children.map(n=>n.value??'').join('');
 assert.ok(title);
 return '---\ntitle: '+JSON.stringify(title)+'\n---\n\n'+text;
}
const walk=(n,p)=>{if(p(n))return n;for(const c of n.childNodes??[]){const a=walk(c,p);if(a)return a;}};
const attr=(n,k)=>n?.attrs?.find(a=>a.name===k)?.value;
const text=n=>n.nodeName==='#text'?n.value:(n.childNodes??[]).map(text).join('');
const findId=(doc,id)=>walk(doc,n=>attr(n,'id')===id);
const sizes=b=>({bytes:Buffer.byteLength(b),gzipBytes:gzipSync(b).length});
try{
 for(const s of sources){
  mkdirSync(join(root,s.lang));
  for(const [i,f] of ['LICENSE-APACHE','LICENSE-MIT'].entries())pinned(s,f,s.licenses[i]);
  for(const [route,f,sha] of s.pages)writeFileSync(join(root,s.lang,route+'.md'),adapt(s,pinned(s,s.prefix+f,sha),f));
  if(s.lang==='ja')writeFileSync(join(root,'ja/index.md'),'# Rust 日本語\n');
 }
 const config={base,entry:'/ja/',title:'Rust',frontmatter:true,search:'body',collections:sources.map(s=>({lang:s.lang,dir:s.lang==='ar'?'rtl':'ltr',label:s.label,source:s.lang,entry:'/'+s.lang+'/',versioned:false,...((mode==='installed'||mode==='fallback')&&(s.lang==='ja'||process.env.LUME_WORDS_ALL)?{search:'body-words'}:{})}))};
 writeFileSync(join(root,'lume.config.mjs'),'export default '+JSON.stringify(config));
 for(const command of ['check','build'])execFileSync(process.execPath,[resolve(cli),command],{cwd:root});
 const out=join(root,'dist-docs'),scopes={};
 for(const s of sources){
  const raw=readFileSync(join(out,s.lang,'_search/index.html'),'utf8'),doc=parse(raw);
  const scriptName=attr(walk(doc,n=>n.tagName==='script'),'src');
  const script=mode==='candidate'&&s.lang==='ja'?readFileSync(new URL('candidate.js',import.meta.url),'utf8'):readFileSync(join(out,scriptName.slice(base.length)),'utf8');
  const resultList=findId(doc,'search-results');
  const entries=resultList.childNodes.filter(n=>n.tagName==='li').map((row,i)=>{
   const anchor=walk(row,n=>n.tagName==='a'),span=walk(anchor,n=>n.tagName==='span'),heading=span?text(span).replace(/^› /,''):'';
   const url=new URL(attr(anchor,'href'),'https://local.invalid'),scope=base+s.lang+'/';
   assert.ok(url.pathname.startsWith(scope));
   const dest=parse(readFileSync(join(out,url.pathname.slice(base.length),'index.html'),'utf8'));
   if(url.hash)assert.ok(findId(dest,decodeURIComponent(url.hash.slice(1))),url.href);
   return {i,page:url.pathname.slice(scope.length).replace(/\/$/,'')||'index',heading,href:url.pathname+url.hash,textContent:text(row),blocks:attr(row,'data-body')||'[]'};
  });
  scopes[s.lang]={entries,script,locale:attr(resultList,'data-locale'),html:sizes(raw)};
 }
 const result=[];
 for(const question of q.filter(x=>!process.env.LUME_QUERY_SPLIT||x.split===process.env.LUME_QUERY_SPLIT)){
  const {entries,script,locale}=scopes[question.scope];
  const rows=entries.map(e=>({...e,hidden:false,querySelector(){return e.heading?{textContent:'› '+e.heading}:null;},getAttribute(k){return k==='data-body'?e.blocks:null;}}));
  const input={value:'',addEventListener(_,fn){this.filter=fn;},focus(){this.focused=true;}},clear={addEventListener(_,fn){this.click=fn;}},status={},controls={hidden:true};
  const list={children:[...rows],getAttribute(k){return k==='data-locale'?(mode==='candidate'?question.scope:locale??null):null;},append(...items){this.children=items;}};
  const document={getElementById:id=>({'search-controls':controls,'search-query':input,'search-status':status,'search-results':list,'search-clear':clear})[id]};
  const intl=mode==='fallback'?{}:Intl;
  vm.runInNewContext(script,{document,Intl:intl});
  const run=()=>{input.value=question.q;input.filter();return list.children.filter(r=>!r.hidden);};
  let hits=run();
  const matches=r=>r.page===question.page&&(!question.heading||r.heading===question.heading);
  if(question.page)assert.ok(rows.some(matches),JSON.stringify(question));
  const index=hits.findIndex(matches);
  const resultRow={...question,count:hits.length,rank:index<0?null:index+1,first:hits.slice(0,5).map(r=>[r.page,r.heading])};
  clear.click();assert.deepEqual(list.children.map(r=>r.i),rows.map(r=>r.i));assert.ok(input.focused);
  const times=[];for(let i=0;i<20;i++){const t=performance.now();run();times.push(performance.now()-t);clear.click();}
  result.push({...resultRow,medianMs:times.sort((a,b)=>a-b)[10]});
 }
 const inventory=Object.fromEntries(Object.entries(scopes).map(([k,v])=>[k,{rows:v.entries.length,html:v.html,script:sizes(v.script)}]));
 const snapshot=(dir,prefix='')=>Object.fromEntries(readdirSync(dir,{withFileTypes:true}).flatMap(f=>f.isDirectory()?Object.entries(snapshot(join(dir,f.name),prefix+f.name+'/')):[[prefix+f.name,createHash('sha256').update(readFileSync(join(dir,f.name))).digest('hex')]]));
 console.log(JSON.stringify({base,mode,node:process.version,icu:process.versions.icu,inventory,result,files:snapshot(out)},null,2));
}finally{rmSync(root,{recursive:true,force:true});}
