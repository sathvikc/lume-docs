// Run inside pinned math-tools. Compare only display node search blocks.
import{readFile}from'node:fs/promises';import path from'node:path';import{unified}from'unified';import parse from'rehype-parse';import{visit}from'unist-util-visit';
const [manifest,work]=process.argv.slice(2).map(p=>path.resolve(p));
const src=JSON.parse(await readFile(manifest,'utf8')).sources[0],indexes=src.nodes.map((n,i)=>n.type==='math'?i+1:null).filter(Boolean),rows=[];
for(const mode of ['baseline','candidate']){
 const raw=await readFile(path.join(work,'root',mode,'dist-docs/_search/index.html'),'utf8'),t=unified().use(parse).parse(raw),result=[];
 visit(t,'element',n=>{if(n.tagName==='li'&&n.properties.dataBody){const target=n.children.find(c=>c.tagName==='a')?.properties.href;for(const i of indexes)if(target==='/automatic-differentiation/#user-content-formula-'+i)result.push({formula:i,blocks:JSON.parse(n.properties.dataBody).length});}});
 rows.push({mode,result});
}
console.log(JSON.stringify(rows,null,2));
