// Source-level syntax scan, not a complete site import. Code spans/fences
// excluded by the established parser; every detected math node has source
// hash/line and parser category, not copied upstream text.
import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkMath from 'remark-math';
import {visit} from 'unist-util-visit';
const args=process.argv.slice(2);
async function walk(root,rel=''){
 let out=[];for(const e of await readdir(path.join(root,rel),{withFileTypes:true})){
  if(e.name.startsWith('.'))continue;const p=rel+e.name;
  if(e.isDirectory())out.push(...await walk(root,p+'/'));else if(p.endsWith('.md'))out.push(p);
 }return out.sort();
}
const results=[];
for(let i=0;i<args.length;i+=2){
 const name=args[i],root=path.resolve(args[i+1]),files=await walk(root),nodes=[];
 for(const file of files){
    const raw=await readFile(path.join(root,file),'utf8'),ast=unified().use(remarkParse).use(remarkMath).parse(raw);
    visit(ast,n=>{if(['math','inlineMath'].includes(n.type))nodes.push({file,line:n.position.start.line,type:n.type,sha:createHash('sha256').update(n.value).digest('hex')});});
 }
 results.push({name,files:files.length,nodes});
}
console.log(JSON.stringify(results,null,2));
