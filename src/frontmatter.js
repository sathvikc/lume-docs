import { parseDocument, isMap, isScalar, isAlias, visit } from 'yaml';

// Metadata is opt-in because a leading Markdown thematic break can otherwise
// be misidentified. Only plain text fields cross into the renderer.
export function readFrontmatter(input,file){
    const open=/^(?:\uFEFF)?---\r?\n/.exec(input);
    if(!open)return {body:input};
    const rest=input.slice(open[0].length);
    const close=/^---[ \t]*(?:\r?\n|$)/m.exec(rest);
    const fail=reason=>{throw Error('Invalid frontmatter in '+file+': '+reason);};
    if(!close)fail('missing closing ---');
    const source=rest.slice(0,close.index);
    if(Buffer.byteLength(source,'utf8')>16384)fail('metadata exceeds 16 KiB');
    const document=parseDocument(source,{schema:'core',uniqueKeys:true});
    if(document.errors.length||document.warnings.length)fail('invalid YAML or unsupported tag');
    if(document.contents!==null&&!isMap(document.contents))fail('expected a YAML mapping');
    visit(document,(_,node)=>{
        if(isAlias(node)||node?.anchor||node?.tag)fail('aliases, anchors and explicit tags are not supported');
    });
    const result={body:rest.slice(close.index+close[0].length)};
    for(const key of ['title','description']){
        const field=document.get(key,true);
        if(field===undefined)continue;
        if(!isScalar(field)||typeof field.value!=='string'||!field.value.trim())fail(key+' must be nonempty text');
        result[key]=field.value.trim();
    }
    // Never accidentally publish a source that explicitly marks itself draft.
    if(document.has('draft')&&document.get('draft')!==false)fail('draft content is not supported; keep drafts outside the publishing source');
    return result;
}
