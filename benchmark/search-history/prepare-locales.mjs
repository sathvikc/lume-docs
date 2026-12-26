// Controlled full chapter copies. No upstream config or build is executed.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const [project,base='/']=process.argv.slice(2);
const sources=[
 {lang:'ja',repo:'rust-lang-ja/book-ja',ref:'5092e5395bf32a65b277c3b1cc1a81ba288c7d46',blob:'d925594f21f63005c6b44373e465fad401d8c936',licenses:['3a391344f2f79d997ee0b02a1d671bc5b2bb5064','26d5dccd989dab1bd0931a298678573bf7ec7643'],label:'日本語',title:'Hello, Cargo!',messages:{searchCount:'{count} 件',searchClear:'クリア'}},
 {lang:'ar',repo:'Khaled-Ghallab/book-rust-ar',ref:'f01222ab7c286f478053bd39b762f3c8603e85f3',blob:'4794305866818e6d6bc19db89eaff92c9a41f36f',licenses:['38634daab005dcffd47d8a68bd958c809fe2b59a','25597d5838fa4cd7ff5c3c2bb1d1b4c3731eda7f'],label:'العربية',title:'!Hello, Cargo',messages:{searchCount:'{count} نتائج',searchClear:'مسح'}}
];
await mkdir(project);
const collections=[];
for(const s of sources){
 const url='https://github.com/'+s.repo+'/blob/'+s.ref+'/';
 const pinned=(file,sha)=>{
   const b=execFileSync('curl',['-fsSL','--max-time','60','https://raw.githubusercontent.com/'+s.repo+'/'+s.ref+'/'+file],{maxBuffer:2*1024*1024});
   assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),sha,file);return b;
 };
 for(const [i,name] of ['LICENSE-APACHE','LICENSE-MIT'].entries())await writeFile(path.join(project,s.lang+'-'+name),pinned(name,s.licenses[i]));
 const raw=pinned('src/ch01-03-hello-cargo.md',s.blob).toString();
 // Only the two pinned definitions point outside the excerpted collection.
 // Keep the complete prose/code and adapt these relative destinations.
 const chapter=raw.replace(/^(\[(?:installation|appendix-e)\]: )([a-z0-9-]+)\.html(?:#[^\n]*)?$/gm,(_,prefix,file)=>prefix+url+'src/'+file+'.md');
 const content='---\ntitle: '+JSON.stringify(s.title)+'\n---\n\n'+chapter+'\n\n[Original source]('+url+'src/ch01-03-hello-cargo.md) · [MIT]('+url+'LICENSE-MIT) · [Apache 2.0]('+url+'LICENSE-APACHE)\n';
 for(const mode of s.lang==='ja'?['body-words',true]:['body']){
   const name=mode===true?'ja-title':s.lang;
   await mkdir(path.join(project,name));
   await writeFile(path.join(project,name,'index.md'),content);
   collections.push({label:mode===true?s.label+' (title)':s.label,lang:s.lang,dir:s.lang==='ar'?'rtl':'ltr',source:name,entry:'/'+name+'/',versioned:false,search:mode,messages:s.messages});
 }
}
await writeFile(path.join(project,'lume.config.mjs'),'export default '+JSON.stringify({base,entry:'/ja/',title:'Rust',frontmatter:true,collections},null,2)+';\n');
