import path from 'node:path';
import { lstat, readFile, realpath } from 'node:fs/promises';

// Publish source as inert text, never as a runnable document or script.
export async function prepareDownloads(names,{root,outDir,sources,entry,safePath,contains}){
    if(names===undefined)return [];
    if(!Array.isArray(names))throw Error('downloads must list individual public source files');
    const seen=new Set(), assets=[];
    for(const name of names){
        const file=await safePath(root,name);
        const resolved=await realpath(file);
        if(contains(outDir,resolved)||sources.some(source=>contains(source,resolved))||seen.has(name.toLowerCase()))
            throw Error('Download must be a distinct file outside output and docs source: '+name);
        seen.add(name.toLowerCase());
        const stat=await lstat(file);
        if(!stat.isFile())throw Error('Download must be a regular file: '+name);
        // Limit accidental huge copies. Binary artifacts need a separate policy.
        if(stat.size>2*1024*1024)throw Error('Download exceeds 2 MiB: '+name);
        const bytes=await readFile(file);
        if(bytes.length>2*1024*1024||bytes.includes(0))throw Error('Download is not UTF-8 text of at most 2 MiB: '+name);
        try{new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
        catch{throw Error('Download is not UTF-8 text: '+name);}
        assets.push({source:file,route:entry+'_downloads/'+name+'/source.txt',download:path.basename(name),bytes});
    }
    return assets;
}
