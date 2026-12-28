// Flatten an authored title as before, but retain native generated GFM
// references. No authored inline element or image becomes title markup.
export function headingTitle(heading){
    const parts=[],fragment=[];
    // A sanitized heading contains only text and elements.
    function append(node){
        if(node.type==='text'){parts.push(node.value);fragment.push(node);}
        else if(Object.hasOwn(node.properties,'dataFootnoteRef')){
            fragment.push({type:'element',tagName:'sup',properties:{},children:[node]});
        }else for(const child of node.children)append(child);
    }
    append(heading);
    return {text:parts.join(''),fragment:fragment.length>parts.length?fragment:undefined};
}
