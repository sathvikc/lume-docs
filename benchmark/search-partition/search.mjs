// Disposable author-side comparison. This is not Lume Docs runtime.
const input=document.querySelector('#query'),clear=document.querySelector('#clear'),
status=document.querySelector('#status'),list=document.querySelector('#results');
const base=document.documentElement.dataset.base,scope=document.documentElement.dataset.scope;
let engine,serial=0;
function reset(){list.replaceChildren();status.textContent='Enter a term';status.dataset.complete='';}
async function search(){
 const id=++serial,q=input.value.trim().slice(0,128);
 if(!q){reset();return;}
 list.replaceChildren();status.textContent='Searching…';status.dataset.complete='pending';
 try{
  if(!engine)engine=import('./_pagefind/pagefind.js').then(async pf=>{await pf.options({baseUrl:base});return pf;});
  const pf=await engine;
  if(id!==serial)return;
  const result=await pf.search(q);
  if(id!==serial)return;
  const data=await Promise.all(result.results.slice(0,5).map(r=>r.data()));
  if(id!==serial)return;
  const rows=[];
  for(const d of data){
   // Only generated, same-origin same-version routes; never insert raw HTML.
   const item=document.createElement('li');
   const add=(title,path)=>{
    const u=new URL(path,location.origin);
    if(u.origin!==location.origin||!u.pathname.startsWith(base+scope+'/')||u.search)throw Error('Unexpected result route');
    const a=document.createElement('a');a.href=u.pathname+u.hash;a.textContent=title;return a;
   };
   item.append(add(d.meta.title,d.url)); 
   for(const sub of (d.sub_results??[]).slice(0,3)){
    const p=document.createElement('p');p.append(add(sub.title,sub.url));item.append(p);
   }
   rows.push(item);
  }
  list.replaceChildren(...rows);
  status.textContent=result.results.length?('Showing '+data.length+' of '+result.results.length+' pages'):'No matching pages';
  status.dataset.complete=q;
 }catch{
  if(id!==serial)return;
  status.textContent='Full-text search unavailable. Use title search.';status.dataset.complete='error';
 }
}
input.addEventListener('input',search);
clear.addEventListener('click',()=>{input.value='';search();input.focus();});
document.querySelector('#controls').hidden=false;
