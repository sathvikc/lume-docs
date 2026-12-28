// GFM task list controls are read-only. Name each one from its adjacent
// visible Markdown, without wrapping links, creating IDs or changing state.
const phrasing=new Set(['a','br','code','del','em','img','kbd','span','strong','sub','sup']);
function inlineText(node){
    if(node.type==='text')return node.value;
    if(node.properties.ariaHidden===true||node.properties.ariaHidden==='true')return '';
    if(node.tagName==='img'){
        const alt=node.properties.alt??'';
        return alt?' '+alt+' ':'';
    }
    if(node.tagName==='br')return ' ';
    return node.children.map(inlineText).join('');
}

export function labelTaskItem(item){
    if(!item.properties.className?.includes('task-list-item'))return;
    // Tight lists have direct inline children; a loose task starts with a
    // paragraph. Subsequent paragraphs and nested list items are not its label.
    const first=item.children.find(child=>child.type==='element');
    const siblings=first?.tagName==='p'?first.children:item.children;
    const index=siblings.findIndex(child=>child.type==='element');
    const checkbox=siblings[index];
    if(checkbox?.tagName!=='input'||checkbox.properties.type!=='checkbox'||checkbox.properties.disabled!==true)return;
    if(checkbox.properties.ariaLabel!==undefined||checkbox.properties.ariaLabelledBy!==undefined)return;
    let text='';
    for(const child of siblings.slice(index+1)){
        if(child.type!=='text'&&!phrasing.has(child.tagName))break;
        text+=inlineText(child);
    }
    const label=text.replace(/\s+/g,' ').trim();
    if(label)checkbox.properties.ariaLabel=label;
}
