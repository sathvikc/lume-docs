// Recognize only exact, paired, attribute-free inline tags in Markdown's
// phrasing AST. They become fixed semantic nodes, never raw HTML.
import {visit} from 'unist-util-visit';

const parents=new Set(['paragraph','heading','tableCell','emphasis','strong','delete','link','linkReference']);
const token=/^<(\/?)(kbd|sub|sup)>$/;
const maximumDepth=16;

export function preserveInlineSemantics(tree){
    visit(tree,node=>parents.has(node.type),parent=>{
        const input=parent.children;
        if(!input?.some(node=>node.type==='html'&&token.test(node.value)))return;
        const output=[],stack=[];
        const append=node=>(stack.at(-1)?.children??output).push(node);
        let groupStart=-1;
        const abandon=end=>{
            for(let i=groupStart;i<=end;i++)output.push(input[i]);
            stack.length=0;groupStart=-1;
        };
        for(let i=0;i<input.length;i++){
            const node=input[i],match=node.type==='html'?token.exec(node.value):null;
            if(match&&!match[1]){
                if(!stack.length)groupStart=i;
                if(stack.length>=maximumDepth){abandon(i);continue;}
                stack.push({tag:match[2],children:[],position:node.position});
            }else if(match&&match[1]){
                if(!stack.length){output.push(node);continue;}
                if(stack.at(-1).tag!==match[2]){abandon(i);continue;}
                const frame=stack.pop();
                const replacement={type:'emphasis',data:{hName:frame.tag},children:frame.children};
                // Preserve source locations for diagnostics; never accept
                // any source HTML attribute or author-provided node data.
                if(frame.position&&node.position)replacement.position={start:frame.position.start,end:node.position.end};
                append(replacement);
                if(!stack.length)groupStart=-1;
            }else if(node.type==='html'&&stack.length){
                // Unsupported HTML inside a pending pair invalidates that
                // group. Preserve ordinary fallback semantics.
                abandon(i);
            }else append(node);
        }
        if(stack.length)abandon(input.length-1);
        parent.children=output;
    });
}
