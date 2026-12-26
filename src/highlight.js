import {visit} from 'unist-util-visit';

// Trusted callback receives plain text, never the HTML tree. Only inert
// text/span nodes are constructed from validated output.
export async function prepareHighlighting({c,pages}){
    const highlight=c.theme.highlightCode;
    if(!highlight)return;
    for(const page of pages){
        const blocks=[];
        visit(page.tree,'element',node=>{
            if(node.tagName!=='pre')return;
            const code=node.children.find(n=>n.type==='element'&&n.tagName==='code');
            const lang=code?.properties?.className?.find(name=>typeof name==='string'&&name.startsWith('language-'))?.slice(9);
            if(lang&&code.children.every(n=>n.type==='text'))blocks.push({pre:node,code,language:lang});
        });
        for(const {pre,code,language} of blocks){
            const text=code.children.map(n=>n.value).join('');
            if(!text)continue;
            try{
                const tokens=await highlight(Object.freeze({code:text,language,file:page.file,route:page.route,collection:c.label}));
                if(tokens===undefined)continue;
                if(!Array.isArray(tokens)||tokens.length>text.length||!tokens.length)throw Error('Expected nonempty text tokens or undefined');
                let offset=0,colored=false;
                const children=[];
                for(const token of tokens){
                    const value=token?.text,className=token?.className;
                    if(typeof value!=='string'||!value||!text.startsWith(value,offset)||
                        (className!==undefined&&(typeof className!=='string'||!/^lume-syntax-[a-z0-9-]{1,64}$/.test(className))))
                        throw Error('Invalid token text or className');
                    offset+=value.length;
                    // UTF-16 substring equality alone is insufficient:
                    // separate spans serialize separately, so splitting a
                    // surrogate pair would emit two replacement characters.
                    const left=text.charCodeAt(offset-1),right=text.charCodeAt(offset);
                    if(left>=0xD800&&left<=0xDBFF&&right>=0xDC00&&right<=0xDFFF)
                        throw Error('Token boundary splits a Unicode surrogate pair; keep the complete code point in one token');
                    const node={type:'text',value};
                    if(className){colored=true;children.push({type:'element',tagName:'span',properties:{className:[className]},children:[node]});}
                    else children.push(node);
                }
                if(offset!==text.length)throw Error('Tokens must preserve the exact code text');
                if(colored){code.children=children;pre.properties.className=[...(pre.properties.className??[]),'lume-highlighted'];}
            }catch(error){
                throw new Error('theme.highlightCode failed for '+page.file+' ('+language+'): '+(error?.message??String(error)),{cause:error});
            }
        }
    }
}
