import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import {visit} from 'unist-util-visit';
const [work,raw,ar]=process.argv.slice(2).map(p=>path.resolve(p)),manifest=JSON.parse(await readFile(new URL('sources.json',import.meta.url)));
const parser=unified().use(remarkParse).use(remarkGfm);
const sha=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const sourceUrl=(s,file)=>'https://github.com/'+s.repo+'/blob/'+s.ref+'/'+file;
async function pinned(s,file,blob){
 const root=s.lang==='ar'?ar:path.join(raw,s.lang),b=await readFile(path.join(root,file));assert.equal(sha(b),blob,file);return b.toString('utf8');
}
const license=await readFile(path.join(raw,'license/files/en-us/mdn/writing_guidelines/attrib_copyright_license/index.md'));assert.equal(sha(license),'feb38e62632c417a1f1ac8df89e05cb9cc78437a');
const titleText=n=>n.value??(n.children??[]).map(titleText).join('');
const blocks=t=>{const a=[];visit(parser.parse(t),'code',n=>a.push([n.lang,n.meta,n.value]));return a;};
const adapted=[],pages={};
for(const s of manifest){
 for(const [f,b] of Object.entries(s.licenses))await pinned(s,f,b);
 pages[s.lang]=[];
 for(const p of s.pages){
  const original=await pinned(s,p.file,p.blob);let text=original,title;
  if(s.lang==='zh-CN'){
   const fm=text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);assert.ok(fm);title=fm[1].match(/^title: (.+)$/m)[1];text=text.slice(fm[0].length).split(/^## 规范$/m)[0];
   text=text.replace(/^{{InteractiveExample\([^\n]+\)}}\s*$/gm,'').replace(/{{jsxref\("([^"]+)"(?:, "([^"]+)")?\)}}/g,(_,a,b)=>'`'+(b??a)+'`').replace(/{{optional_inline}}/g,'（可选）');assert.doesNotMatch(text,/{{[^}]+}}/);
  }else{
   // Source is mdBook Markdown, English source comments are not translated
   // visible content; remove comment blocks and inert wrapper/anchor lines.
   text=text.replace(/<!--[\s\S]*?-->/g,'').replace(/^<\/?Listing[^>]*>\s*$/gm,'').replace(/^<a id="[^"]+"><\/a>\s*$/gm,'');
   const tree=parser.parse(text),h=tree.children.find(n=>n.type==='heading');assert.ok(h);title=titleText(h);
  }
  const code=blocks(text),tree=parser.parse(text),edits=[];
  visit(tree,['link','definition'],n=>{
   if(!n.url||/^[a-z][a-z\d+.-]*:/i.test(n.url))return;
   const url=n.url;
   let dest;
   if(s.lang==='zh-CN')dest=url.startsWith('#')?'https://developer.mozilla.org/zh-CN/docs/'+p.file.slice('files/zh-cn/'.length).replace(/\/index\.md$/,'')+url:new URL(url,'https://developer.mozilla.org/').href;
   else if(url.startsWith('#'))dest=sourceUrl(s,p.file)+url;
   else if(url.startsWith('../std/')||url.startsWith('../nomicon/'))dest=new URL(url,'https://doc.rust-lang.org/book/').href;
   else{const u=new URL(url,'https://source.invalid/'+p.file);assert.equal(u.origin,'https://source.invalid');dest=sourceUrl(s,decodeURIComponent(u.pathname.slice(1)).replace(/\.html$/,'.md'))+u.hash;}
   const start=n.position.start.offset,end=n.position.end.offset,at=text.slice(start,end).lastIndexOf(url);assert.ok(at>=0,url);edits.push([start+at,start+at+url.length,dest]);
  });
  for(const [a,b,v] of edits.sort((x,y)=>y[0]-x[0]))text=text.slice(0,a)+v+text.slice(b);
  assert.deepEqual(blocks(text),code,'code blocks changed during link adaptation');
  const licenseLink=s.lang==='zh-CN'?'https://github.com/mdn/content/blob/b7f0930346223bb7a1b2e425e7dfdc8be3a4af5d/files/en-us/mdn/writing_guidelines/attrib_copyright_license/index.md':sourceUrl(s,'LICENSE-MIT');
  text='---\ntitle: '+JSON.stringify(title)+'\n---\n\n'+text+'\n\n[Original source]('+sourceUrl(s,p.file)+') · [License]('+licenseLink+')\n';
  pages[s.lang].push({route:p.route,text,title});
  adapted.push({lang:s.lang,route:p.route,sourceBlob:p.blob,adaptedSha256:createHash('sha256').update(text).digest('hex'),codeBlocks:code.length,title,headings:tree.children.filter(n=>n.type==='heading').map(titleText)});
 }
}
await mkdir(work,{recursive:true});
const labels={ja:'日本語','zh-CN':'简体中文',ar:'العربية'},messages={ja:{searchCount:'{count} 件',searchClear:'クリア'},'zh-CN':{searchCount:'{count} 项',searchClear:'清除'},ar:{searchCount:'{count} نتائج',searchClear:'مسح'}};
for(const base of ['/','/project/']){
 const root=path.join(work,base==='/'?'root':'sub');await mkdir(root,{recursive:true});const collections=[];
 for(const lang of ['ja','zh-CN','ar'])for(const [mode,search] of [['title',true],['body','body'],['words','body-words']]){
  const name=lang.toLowerCase()+'-'+mode;await mkdir(path.join(root,name));await writeFile(path.join(root,name,'index.md'),'# '+labels[lang]+'\n');
  for(const p of pages[lang])await writeFile(path.join(root,name,p.route+'.md'),p.text);
  collections.push({label:labels[lang]+' '+mode,lang,dir:lang==='ar'?'rtl':'ltr',source:name,entry:'/'+name+'/',versioned:false,search,messages:messages[lang]});
 }
 // Distinct old snapshot for one locale checks coverage isolation and real
 // version route boundaries, not a claim about historic source versions.
 await mkdir(path.join(root,'ar-archive'));await writeFile(path.join(root,'ar-archive/index.md'),'# الأرشيف\n');await writeFile(path.join(root,'ar-archive/structs.md'),pages.ar.find(p=>p.route==='structs').text);
 collections.push({label:'العربية archive',lang:'ar',dir:'rtl',source:'ar-archive',entry:'/ar-archive/',search:'body-words',messages:messages.ar});
 await writeFile(path.join(root,'lume.config.mjs'),'export default '+JSON.stringify({base,entry:'/ja-title/',title:'Localized technical documentation research',frontmatter:true,collections},null,2));
}
console.log(JSON.stringify({adapted},null,2));
