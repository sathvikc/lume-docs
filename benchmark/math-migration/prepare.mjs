// Pin complete source files and license blobs, then project exact math nodes
// from their Markdown AST into a small disposable docs corpus. No whole
// MyST/MDX migration, no copied original content committed.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkMath from 'remark-math';
import {visit} from 'unist-util-visit';
const [input,work]=process.argv.slice(2).map(p=>path.resolve(p));
const sha=x=>createHash('sha256').update(x).digest('hex');
const files=[
 ['automatic-differentiation.md','b4b51a655b658d295ec84487f0b420f1d66e7aa50cd77ae7dfe4127bfefc09ef','jax','docs/automatic-differentiation.md'],
 ['jacobian-vector-products.md','fbb93116559d65d4c4fd2f5f053c2950e137c017fee6b60d03f13f25a4da56a9','jax','docs/jacobian-vector-products.md'],
 ['transformations.md','7a3eb4f9f726316658ad37744a6271d803d91184a8cc673ca1aebe582f1fd5b8','jax','docs/101/transformations.md'],
 ['vitepress-markdown.md','7272109abef3e15714559a8c9727b81866818bfc1f215409e6aafffe09ef001d','vitepress','docs/en/guide/markdown.md']
];
const refs={jax:['jax-ml/jax','d3f925f7906fa59f5b62a3d54f7856f2765d4fe8','Apache-2.0'],vitepress:['vuejs/vitepress','82705dd4c47e349ca05fab497283b5fa618f43b7','MIT']};
for(const [f,expected] of [['LICENSE','cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30'],['vitepress-LICENSE','6db2f08c2112251083b26df3117dde40c5589d337195953531e7e677d1a600e5']])assert.equal(sha(await readFile(path.join(input,f))),expected);
const cases=[];
for(const [name,hash,key,source] of files){
    const b=await readFile(path.join(input,name));assert.equal(sha(b),hash);const raw=b.toString(),ast=unified().use(remarkParse).use(remarkMath).parse(raw),nodes=[];
    visit(ast,n=>{if(['math','inlineMath'].includes(n.type)){const excerpt=raw.slice(n.position.start.offset,n.position.end.offset);nodes.push({type:n.type,line:n.position.start.line,column:n.position.start.column,start:n.position.start.offset,end:n.position.end.offset,sha:sha(n.value),rawSha:sha(excerpt),value:n.value,excerpt});}});
    cases.push({name,key,source,hash,ref:refs[key],nodes});
}
const dirs=[];
for(const base of ['/','/project/'])for(const mode of ['baseline','candidate']){
    const project=path.join(work,base==='/'?'root':'sub',mode);await mkdir(path.join(project,'docs'),{recursive:true});
    await writeFile(path.join(project,'lume.config.mjs'),'export default '+JSON.stringify({base,search:'body',siteUrl:'https://docs.example.invalid'+base})+';\n');
    let index='# Mathematical notation research\n\n';
    for(const c of cases){
        const [repo,ref,license]=c.ref,url='https://github.com/'+repo+'/blob/'+ref+'/'+c.source;
        index+='- ['+c.name+']('+c.name+')\n';
        let chapter='# '+c.name+'\n\nExact formula excerpts from [source]('+url+'); '+license+'. Source prose and unrelated syntax excluded.\n\n';
        for(const [i,n] of c.nodes.entries()){
            // An inline node is embedded in ordinary paragraph text; standalone
            // double dollars can otherwise be reclassified as a flow math block.
            chapter+='## Formula '+(i+1)+'\n\n'+(n.type==='inlineMath'?'Notation: '+n.excerpt+'.':n.excerpt)+'\n\n';
        }
        await writeFile(path.join(project,'docs',c.name),chapter);
    }
    await writeFile(path.join(project,'docs','index.md'),index+'\n[Controls](controls.md)\n');
    await writeFile(path.join(project,'docs','controls.md'),'# Syntax controls\n\nAn escaped price: \\$5 and \\$10. Ordinary currency: $5 and $10.\n\nInline code `$a+b$` and a fence:\n\n```js\nconst value = "$x$";\n```\n\n<math><mtext>RAW_MARKER</mtext></math><script>UNSAFE_MARKER</script>\n');
    dirs.push({base,mode,project});
}
await writeFile(path.join(work,'cases.json'),JSON.stringify(dirs,null,2));
console.log(JSON.stringify({sources:cases.map(c=>({...c,nodes:c.nodes.map(({value,excerpt,...n})=>n)}))},null,2));
