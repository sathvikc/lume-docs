// Run inside the pinned math tool consumer. Compare normalized textual
// fallback in baseline docs to the exact source delimiter excerpts.
import {readFile} from 'node:fs/promises';import path from 'node:path';import {unified} from 'unified';import rehypeParse from 'rehype-parse';import {visit} from 'unist-util-visit';import {createHash} from 'node:crypto';
const [sourceDir,manifest,work]=process.argv.slice(2).map(p=>path.resolve(p)),sources=JSON.parse(await readFile(manifest,'utf8')).sources;
const norm=v=>v.replace(/\s+/g,' ').trim(),text=n=>n.type==='text'?n.value:(n.children??[]).map(text).join(''),sha=v=>createHash('sha256').update(v).digest('hex');
const rows=[];
for(const src of sources){
 const raw=await readFile(path.join(sourceDir,src.name),'utf8'),html=await readFile(path.join(work,'root/baseline/dist-docs',src.name.replace(/\.md$/,''),'index.html'),'utf8'),tree=unified().use(rehypeParse).parse(html);
 let article;visit(tree,'element',n=>{if(n.tagName==='article')article=n;});
 const sections=[];let current;
 for(const n of article.children){if(n.type==='element'&&n.tagName==='h2'){current=[];sections.push(current);}else if(current)current.push(n);}
 const values=src.nodes.map((n,i)=>{const excerpt=raw.slice(n.start,n.end),expected=norm(n.type==='inlineMath'?'Notation: '+excerpt+'.':excerpt),observed=norm(sections[i].map(text).join(''));return {line:n.line,type:n.type,exact:expected===observed,expectedSha:sha(expected),observedSha:sha(observed)};});
 rows.push({source:src.name,total:values.length,exact:values.filter(v=>v.exact).length,values});
}
console.log(JSON.stringify(rows,null,2));
