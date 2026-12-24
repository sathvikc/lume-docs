// Only this precise Markdown disclosure pattern is supported. Build semantic
// AST nodes with plain-text summaries, not arbitrary source HTML.
export default function details() {
    return tree => {
        const children=tree.children;
        for(let i=0;i<children.length;i++){
            const start=children[i];
            if(start.type!=='html')continue;
            const match=/^<details>\r?\n<summary>([^<>&\r\n]+)<\/summary>$/.exec(start.value.trim());
            if(!match)continue;
            const end=children.findIndex((node,j)=>j>i&&node.type==='html'&&node.value.trim()==='</details>');
            if(end<0)continue;
            if(children.slice(i+1,end).some(node=>node.type==='html'&&/<\/?details\b/i.test(node.value)))continue;
            const summary={type:'paragraph',data:{hName:'summary'},children:[{type:'text',value:match[1]}]};
            children.splice(i,end-i+1,{type:'blockquote',data:{hName:'details'},children:[summary,...children.slice(i+1,end)]});
        }
    };
}
