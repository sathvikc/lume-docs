import {lstat,readFile,realpath} from 'node:fs/promises';
import {visit} from 'unist-util-visit';

const names=/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$/;
const maxFile=2*1024*1024,maxSources=8*1024*1024,maxSnippet=64*1024,maxPage=512*1024;
function fields(value,label){
    if(!value||typeof value!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(value)))
        throw Error(label+' must be a plain object');
    return Reflect.ownKeys(value).map(key=>{
        const descriptor=Object.getOwnPropertyDescriptor(value,key);
        if(typeof key!=='string'||!descriptor.enumerable||!Object.hasOwn(descriptor,'value'))throw Error(label+' requires named data properties');
        return [key,descriptor.value];
    });
}

// Deliberately a line convention rather than a programming-language parser.
// Entire files preserve markers; an extracted region excludes its two markers.
function regionMarker(line){
    const text=line.trim();
    let style,payload;
    if(text.startsWith('//')){style='slash';payload=text.slice(2).trimStart();}
    else if(text.startsWith('<!--')&&text.endsWith('-->')){style='html';payload=text.slice(4,-3).trim();}
    else if(text.startsWith('#')){style='hash';payload=text.slice(1).trimStart();}
    else return;
    if(style!=='hash'){
        if(!payload.startsWith('#'))return;
        payload=payload.slice(1);
    }
    const match=/^(region|endregion)(?=[ \t]|$)(.*)$/.exec(payload);
    if(match)return {style,begin:match[1]==='region',name:match[2].trim()};
}
function readRegions(text,file){
    const lines=text.split('\n'),regions=new Map();
    let start;
    const fail=reason=>{throw Error('Invalid snippet regions in '+file+': '+reason);};
    for(const [i,line] of lines.entries()){
        const marker=regionMarker(line);
        if(!marker)continue;
        if(marker.name&&!names.test(marker.name))fail('invalid region name at line '+(i+1));
        if(marker.begin){
            if(!marker.name||start||regions.has(marker.name))fail('missing, nested or duplicate region at line '+(i+1));
            start={...marker,i};
        }else{
            if(!start||start.style!==marker.style||marker.name&&marker.name!==start.name)fail('unmatched region end at line '+(i+1));
            regions.set(start.name,lines.slice(start.i+1,i).join('\n'));start=undefined;
        }
    }
    if(start)fail('unclosed region '+start.name);
    return regions;
}

// Only config can choose public files; Markdown can select a named entry.
// Never read a path supplied by content, expose a file URL, or execute code.
export async function prepareSnippets(input,{root,outDir,sources,safePath,contains}){
    if(input===undefined)return undefined;
    const entries=fields(input,'snippets'),result=new Map(),cache=new Map();
    if(entries.length>128)throw Error('snippets must list at most 128 entries per collection');
    let total=0;
    for(const [id,option] of entries){
        if(!names.test(id))throw Error('Invalid snippet name: '+id);
        const spec=typeof option==='string'?{file:option}:Object.fromEntries(fields(option,'snippets.'+id));
        if(typeof spec.file!=='string'||Object.keys(spec).some(key=>!['file','region'].includes(key))||
            (spec.region!==undefined&&(typeof spec.region!=='string'||!names.test(spec.region))))throw Error('snippets.'+id+' requires a file and optional region name');
        const file=await safePath(root,spec.file),resolved=await realpath(file);
        if(contains(outDir,resolved)||sources.some(source=>contains(source,resolved)))throw Error('Snippet must be outside output and docs sources: '+spec.file);
        if(!cache.has(resolved)){
            const stat=await lstat(file);
            if(!stat.isFile())throw Error('Snippet must be a regular file: '+spec.file);
            if(stat.size>maxFile||total+stat.size>maxSources)throw Error('Snippet source exceeds size limit: '+spec.file);
            const bytes=await readFile(file);total+=bytes.length;
            if(bytes.length>maxFile||total>maxSources||bytes.includes(0))throw Error('Snippet source must be bounded UTF-8 text: '+spec.file);
            let decoded;
            try{decoded=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
            catch{throw Error('Snippet source must be UTF-8 text: '+spec.file);}
            // Code blocks already normalize line breaks and end in a newline.
            cache.set(resolved,{text:decoded.replace(/\r\n?/g,'\n').replace(/\n$/,'')});
        }
        const cached=cache.get(resolved);
        let value=cached.text;
        if(spec.region!==undefined){
            const regions=cached.regions??=readRegions(cached.text,spec.file);
            if(!regions.has(spec.region))throw Error('Invalid snippet regions in '+spec.file+': region not found: '+spec.region);
            value=regions.get(spec.region);
        }
        if(!value.trim()||Buffer.byteLength(value)>maxSnippet)throw Error('Snippet must contain text of at most 64 KiB: '+id);
        result.set(id,{source:file,value});
    }
    return result;
}

export function includeSnippets(markdown,snippets,file){
    if(snippets===undefined)return;
    let total=0,count=0;
    visit(markdown,'code',node=>{
        // Match only a reserved fence metadata token, not ordinary prose,
        // code contents, or a snippet directive printed in a longer fence.
        if(!node.lang?.startsWith('snippet=')&&!/(?:^|\s)snippet(?:=|(?=\s|$))/.test(node.meta??''))return;
        const fail=reason=>{throw Error('Invalid snippet in '+file+':'+(node.position?.start.line??'?')+': '+reason);};
        const id=/^snippet=([A-Za-z0-9_][A-Za-z0-9_.-]{0,63})$/.exec(node.meta)?.[1];
        if(!id||!node.lang||node.lang.startsWith('snippet=')||node.value.trim())fail('use an empty code fence with a language and snippet=name');
        const snippet=snippets.get(id);
        if(!snippet)fail('unknown snippet '+id);
        total+=Buffer.byteLength(snippet.value);count++;
        if(count>128||total>maxPage)fail('page exceeds 128 snippet references or 512 KiB of included code');
        node.value=snippet.value;node.meta=null;
    });
}
