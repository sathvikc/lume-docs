// Optional author-side comparison. Read known generated files only; no config,
// code, network, automatic route suggestions or writes.
import assert from'node:assert/strict';import{lstat,readFile,realpath,readdir}from'node:fs/promises';import path from'node:path';import{pathToFileURL}from'node:url';
const validRoute=s=>typeof s==='string'&&s.endsWith('/')&&(s==='/'||/^\/(?:[A-Za-z0-9_][A-Za-z0-9_.-]*\/)+$/.test(s));
const baseOk=s=>typeof s==='string'&&s.endsWith('/')&&/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(s);
const sorted=a=>[...a].sort((a,b)=>a<b?-1:a>b?1:0);
const safeSegment=s=>/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(s)&&!/[\r\n]/.test(s);
const attrs=(node,k)=>node?.attrs?.find(a=>a.name===k)?.value;
// HTML keywords are ASCII case-insensitive; rel uses ASCII whitespace tokens.
const asciiLower=s=>String(s??'').replace(/[A-Z]/g,c=>c.toLowerCase());
const htmlNode=(n,tag)=>n.tagName===tag&&n.namespaceURI==='http://www.w3.org/1999/xhtml';
const relHas=(n,keyword)=>htmlNode(n,'link')&&asciiLower(attrs(n,'rel')).split(/[\t\n\f\r ]+/).includes(keyword);
const noindexMeta=n=>htmlNode(n,'meta')&&asciiLower(attrs(n,'name'))==='robots'&&asciiLower(attrs(n,'content')).split(/[,\t\n\f\r ]+/).includes('noindex');
function nodes(root){const out=[],stack=[root];while(stack.length){const n=stack.pop();out.push(n);const c=n.childNodes??[];for(let i=c.length-1;i>=0;i--)stack.push(c[i]);}return out;}
function redirectSignature(tree){
 const refresh=tree.filter(n=>htmlNode(n,'meta')&&asciiLower(attrs(n,'http-equiv'))==='refresh');
 const canonical=tree.filter(n=>relHas(n,'canonical'));
 const robots=tree.some(noindexMeta);
 // The fixed generated redirect has all three markers; search and the
 // legacy fallback have no canonical/refresh pair. Never execute the script.
 if(!refresh.length||!canonical.length||!robots)return undefined;
 assert.equal(refresh.length,1,'Ambiguous redirect refresh');assert.equal(canonical.length,1,'Ambiguous redirect canonical');
 const content=attrs(refresh[0],'content'),links=tree.filter(n=>htmlNode(n,'a')&&attrs(n,'href')!==undefined);
 assert.ok(typeof content==='string'&&content.startsWith('0; url=')&&links.length===1&&attrs(links[0],'href')===content.slice(7),'Redirect refresh and anchor disagree');
 return content.slice(7);
}
async function snapshot(root,base,parse){
 root=path.resolve(root);assert.ok((await lstat(root)).isDirectory()&&await realpath(root)===root,'Expected ordinary snapshot directory');
 let bytesRead=0;
 async function read(file,optional=false){let current=root;const parts=file.split('/');for(let i=0;i<parts.length;i++){current=path.join(current,parts[i]);let st;try{st=await lstat(current);}catch(e){if(optional&&e.code==='ENOENT'&&i===parts.length-1)return;throw e;}assert.ok(!st.isSymbolicLink(),'Snapshot symlink refused');if(i<parts.length-1)assert.ok(st.isDirectory(),'Expected directory');else{assert.ok(st.isFile()&&st.size<=16*1024*1024,'Snapshot file is not ordinary or exceeds 16 MiB');bytesRead+=st.size;assert.ok(bytesRead<=512*1024*1024,'Snapshot read budget exceeds 512 MiB');}}return await readFile(current,'utf8');}
 assert.equal(await read('.lume-docs-output'),'lume-docs\n','Expected Lume Docs owned output');const manifest=JSON.parse(await read('manifest.json'));assert.ok(Array.isArray(manifest)&&manifest.length>0&&manifest.length<=20000,'Invalid manifest or over 20,000 pages');const pages=new Map();let idCount=0;
 for(const row of manifest){assert.ok(validRoute(row?.route)&&!pages.has(row.route),'Invalid or duplicate manifest route');const tree=nodes(parse(await read(row.route.slice(1)+'index.html'))),articles=tree.filter(n=>n.tagName==='article');assert.equal(articles.length,1,'Expected exactly one article at '+row.route);assert.ok(tree.some(n=>relHas(n,'stylesheet')&&attrs(n,'href')===base+'_lume/site.css'),'Snapshot deployment base does not match '+row.route);const ids=nodes(articles[0]).map(n=>attrs(n,'id')).filter(x=>x!==undefined&&x!=='');const counts=new Map();for(const n of tree){const id=attrs(n,'id');if(id)counts.set(id,(counts.get(id)??0)+1);}assert.ok(ids.every(id=>counts.get(id)===1),'Ambiguous article ID at '+row.route);idCount+=ids.length;assert.ok(idCount<=200000,'Over 200,000 article IDs');const noindex=tree.some(noindexMeta);pages.set(row.route,{ids:new Set(ids),...(typeof row.collection==='string'?{collection:row.collection}:{}),noindex});}
 const raw=await read('redirects.json',true),map=raw===undefined?{}:JSON.parse(raw);assert.ok(map&&typeof map==='object'&&!Array.isArray(map)&&Object.keys(map).length<=20000,'Invalid redirect map');const redirects=new Map();for(const [route,target]of Object.entries(map)){assert.ok(validRoute(route)&&!pages.has(route)&&typeof target==='string'&&target.startsWith(base)&&!/[\\\u0000-\u0020?]/.test(target),'Invalid redirect');const [publicRoute,encoded='',...rest]=target.split('#');assert.equal(rest.length,0,'Invalid redirect fragment');const dest='/'+publicRoute.slice(base.length);assert.ok(validRoute(dest)&&pages.has(dest),'Unknown redirect destination');let fixed='';try{fixed=decodeURIComponent(encoded);}catch{throw Error('Invalid redirect encoding');}assert.ok(!fixed||pages.get(dest).ids.has(fixed),'Unknown fixed redirect fragment');const html=nodes(parse(await read(route.slice(1)+'index.html')));assert.equal(redirectSignature(html),target,'Redirect HTML disagrees with map');redirects.set(route,{to:dest,fixed:fixed||null});}
 // Cross-check definite generated reading/redirect files absent from the
 // authoritative inventories. Only safe directory paths and index.html are
 // inspected; unknown nonreading index files are not classified as pages.
 let entries=0;
 async function walk(dir,route,depth){
  assert.ok(depth<=32,'Snapshot directory depth exceeds 32');
  const list=await readdir(dir,{withFileTypes:true});entries+=list.length;assert.ok(entries<=100000,'Snapshot exceeds 100,000 directory entries');
  for(const e of list){
   if(e.name==='index.html'&&!e.isDirectory()){
    const file=path.join(dir,e.name),info=await lstat(file);assert.ok(info.isFile()&&!info.isSymbolicLink(),'Snapshot index is not an ordinary file');
    if(pages.has(route)||redirects.has(route))continue;
    const tree=nodes(parse(await read(route.slice(1)+'index.html')));
    const article=tree.some(n=>n.tagName==='article');
    const stylesheet=tree.some(n=>relHas(n,'stylesheet')&&attrs(n,'href')===base+'_lume/site.css');
    assert.ok(!(article&&stylesheet),'Reading page missing from manifest: '+route);
    assert.equal(redirectSignature(tree),undefined,'Generated redirect missing from redirects.json: '+route);
   }else if(safeSegment(e.name)&&(e.isDirectory()||e.isSymbolicLink())){
    const child=path.join(dir,e.name),info=await lstat(child);assert.ok(info.isDirectory()&&!info.isSymbolicLink(),'Snapshot symlink or invalid directory refused');await walk(child,route+e.name+'/',depth+1);
   }
  }
 }
 await walk(root,'/',0);
 return{pages,redirects};
}
export async function compare(previous,next,base,parse){assert.ok(baseOk(base),'Provide one shared deployment base');const a=await snapshot(previous,base,parse),b=await snapshot(next,base,parse);const pages=[];
 for(const route of sorted(a.pages.keys())){const old=a.pages.get(route),direct=b.pages.get(route),redirect=b.redirects.get(route),target=direct??(redirect?b.pages.get(redirect.to):undefined);const same=sorted([...old.ids].filter(id=>target?.ids.has(id))),missing=sorted([...old.ids].filter(id=>!target?.ids.has(id)));pages.push({route,status:direct?'retained-page':redirect?'explicit-redirect-review-delivery':'removed-page',...(old.collection?{previousCollection:old.collection}:{}),previousNoindex:old.noindex,...(target?{destinationNoindex:target.noindex}:{}),...(redirect?{destination:redirect.to,fixedFragment:redirect.fixed}:{}),matchingIds:same,missingIds:missing});}
 const redirects=sorted(a.redirects.keys()).map(route=>{const old=a.redirects.get(route),next=b.redirects.get(route);return{route,previous:old,status:next?JSON.stringify(old)===JSON.stringify(next)?'retained-redirect':'changed-redirect':b.pages.has(route)?'now-page':'removed-redirect',...(next?{next}:{})};});
 return{base,scope:'Article IDs and explicit directory routes only. Redirect fragment delivery and semantic equivalence require review.',pages,redirects,addedPages:sorted([...b.pages.keys()].filter(r=>!a.pages.has(r)&&!a.redirects.has(r))),addedRedirects:sorted([...b.redirects.keys()].filter(r=>!a.pages.has(r)&&!a.redirects.has(r)))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const [old,next,base,parser]=process.argv.slice(2);if(!old||!next||!base||!parser)throw Error('Usage: node report.mjs OLD_OUTPUT NEW_OUTPUT BASE PARSE5_ENTRY');const {parse}=await import(pathToFileURL(path.resolve(parser)));console.log(JSON.stringify(await compare(old,next,base,parse),null,2));}
