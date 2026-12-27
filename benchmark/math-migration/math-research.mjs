// Disposable experiment only. Copy into separately pinned math-tools folder.
// Native MathML from patched KaTeX, never author HTML. Standard sanitizer
// uses an explicit subset sufficient for these frozen formulas; unfamiliar
// renderer output fails closed rather than silently changing a formula.
import {unified} from 'unified';
import rehypeParse from 'rehype-parse';
import {sanitize} from 'hast-util-sanitize';
import katex from 'katex';
import remarkMath from 'remark-math';
export {remarkMath};
const tags=['math','semantics','mrow','mi','annotation','mo','msup','mn','mtable','mtr','mtd','mstyle','msub','mspace','mfrac','msqrt','mover','mtext'];
const attrs={math:[['xmlns','http://www.w3.org/1998/Math/MathML'],['display','block','inline']],annotation:[['encoding','application/x-tex']],mi:['mathvariant'],mo:['stretchy','mathvariant','lspace','rspace','separator'],mn:['mathvariant'],mtable:['rowspacing','columnalign','columnspacing'],mstyle:['scriptlevel','displaystyle'],mspace:['width'],mover:['accent']};
const schema={tagNames:tags,attributes:attrs,protocols:{},ancestors:{},clobber:[],strip:[]};
const parser=unified().use(rehypeParse,{fragment:true});
const shape=n=>n.type==='text'?['text',n.value]:[n.type,n.tagName??null,n.properties??null,...(n.children??[]).map(shape)];
const findMath=n=>n.tagName==='math'?n:(n.children??[]).map(findMath).find(Boolean);
export function renderMath(value,displayMode){
    if(typeof value!=='string'||value.length>4096)throw Error('Math research input exceeds 4096 characters');
    let denied=false,html;
    try {
        html=katex.renderToString(value,{output:'mathml',trust:()=>{denied=true;return false;},strict:'error',throwOnError:true,maxExpand:1000,maxSize:10,displayMode,macros:Object.create(null)});
    }catch{throw Error('Math research renderer refused expression');}
    if(denied)throw Error('Math research trust policy refused expression');
    const generated=findMath(parser.parse(html));
    if(!generated)throw Error('Math research renderer produced no math');
    const clean=sanitize(generated,schema);
    if(JSON.stringify(shape(clean))!==JSON.stringify(shape(generated)))throw Error('Math research MathML subset refused renderer output');
    return clean;
}
export function mathSchema(base){
    return {...base,tagNames:[...base.tagNames,...tags],attributes:{...base.attributes,...attrs}};
}
export const handlers={math:(_state,node)=>renderMath(node.value,true),inlineMath:(_state,node)=>renderMath(node.value,false)};
