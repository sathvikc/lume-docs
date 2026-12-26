// Private watch-session cache of sanitized Markdown, before page-specific
// heading/link/search mutations. Read the source every time; only exact
// text and the same footer mode may share a result.
const sessions=new WeakMap();
export function makeWatchMarkdownCache(maxEntries=512,maxBytes=24*1024*1024){
    const entries=new Map(),used=new Set();
    let bytes=0;
    return {
        begin(){used.clear();},
        // Remove entries not used by the latest successful build. A failed
        // build may have stopped halfway through the sources; keep its
        // previous cache rather than evicting otherwise hot entries.
        finish(){
            for(const [key,entry] of entries)if(!used.has(key)){
                bytes-=entry.bytes;entries.delete(key);
            }
            used.clear();
        },
        async parse(body,stripFooter,create,inlineSemantics=false){
            const key=(stripFooter?'1':'0')+(inlineSemantics?'1':'0')+body,hit=entries.get(key);
            if(hit){
                used.add(key);
                // The later heading and URL passes mutate the tree. Never
                // return the cached object or share mutations across pages.
                return JSON.parse(hit.data);
            }
            const tree=await create();
            // Stop admitting new entries when full. A sequential scan of a
            // larger site must not evict all hot entries on every build.
            if(entries.size>=maxEntries||bytes+Buffer.byteLength(key)>maxBytes)return tree;
            const data=JSON.stringify(tree),size=Buffer.byteLength(key)+Buffer.byteLength(data);
            if(bytes+size<=maxBytes){
                entries.set(key,{data,bytes:size});bytes+=size;used.add(key);
            }
            return tree;
        }
    };
}
export function enableWatchMarkdown(config){
    if(config!==null&&(typeof config==='object'||typeof config==='function'))sessions.set(config,makeWatchMarkdownCache());
}
export function disableWatchMarkdown(config){sessions.delete(config);}
export function watchMarkdown(config){return sessions.get(config);}
export function cachedMarkdown(cache,body,stripFooter,create,inlineSemantics=false){
    return cache?cache.parse(body,stripFooter,create,inlineSemantics):create();
}
