import { parseDocument, isMap, isScalar, isSeq, isAlias, visit } from 'yaml';

// Metadata is opt-in because a leading Markdown thematic break can otherwise
// be misidentified. Only plain text fields cross into the renderer.
export function readFrontmatter(input,file,inspectFields){
    const open=/^(?:\uFEFF)?---[ \t]*\r?\n/.exec(input);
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
    if(document.get('layout')==='home'){
        const text=(node,label,optional=false)=>{
            if(node===undefined&&optional)return undefined;
            if(!isScalar(node)||typeof node.value!=='string'||!node.value.trim())fail(label+' must be nonempty text');
            return node.value.trim();
        };
        const map=(node,label)=>{
            if(!isMap(node))fail(label+' must be a mapping');
            return node;
        };
        const sequence=(node,label)=>{
            if(node===undefined)return [];
            if(!isSeq(node)||node.items.length>24)fail(label+' must be a list of at most 24 entries');
            return node.items;
        };
        const hero=document.get('hero',true);
        const h=hero===undefined?null:map(hero,'hero');
        result.home={
            tagline:text(h?.get('tagline',true),'hero.tagline',true),
            actions:sequence(h?.get('actions',true),'hero.actions').map((item,i)=>{
                const a=map(item,'hero.actions['+i+']');
                return {text:text(a.get('text',true),'action.text'),link:text(a.get('link',true),'action.link')};
            }),
            features:sequence(document.get('features',true),'features').map((item,i)=>{
                const f=map(item,'features['+i+']');
                return {title:text(f.get('title',true),'feature.title'),details:text(f.get('details',true),'feature.details',true),link:text(f.get('link',true),'feature.link',true)};
            })
        };
        // A VitePress-style main hero text is also a useful title fallback.
        result.title??=text(h?.get('text',true),'hero.text',true);
    }
    // Never accidentally publish a source that explicitly marks itself draft.
    if(document.has('draft')&&document.get('draft')!==false)fail('draft content is not supported; keep drafts outside the publishing source');
    if(inspectFields){
        const recognized=new Set(['title','description','draft',...(result.home?['layout','hero','features']:[])]);
        inspectFields((document.contents?.items??[]).map(pair=>pair.key?.value).filter(key=>!recognized.has(key)));
    }
    return result;
}
