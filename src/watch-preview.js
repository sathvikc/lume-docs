import { lstat,readdir } from 'node:fs/promises';
import path from 'node:path';
import { build } from './index.js';
import { enableWatchMarkdown,disableWatchMarkdown,watchMarkdown } from './watch-markdown.js';

// Poll metadata rather than depend on the platform's recursive watch support.
// Do not descend into symlinks or scan the repository, output, or node_modules.
const statPath=async file=>{
    try{return await lstat(file,{bigint:true});}
    catch(e){if(e.code==='ENOENT'||e.code==='ENOTDIR')return null;throw e;}
};
const signature=(file,stat)=>stat
    ?[file,String(stat.dev),String(stat.ino),String(stat.size),String(stat.mtimeNs),String(stat.ctimeNs),String(stat.mode)]
    :['missing',file];
// Validate all ancestors as well as the leaf before walking. Like build's
// path checks this protects ordinary edits, not hostile concurrent replacement
// between a stat and a directory read.
export async function fingerprintPath(root,file,tree=false){
    const relative=path.relative(root,file);
    if(path.isAbsolute(relative)||relative==='..'||relative.startsWith('..'+path.sep))throw Error('Watch path outside project');
    let current=root,stat=await statPath(current);
    for(const part of relative.split(path.sep).filter(Boolean)){
        if(!stat?.isDirectory()||stat.isSymbolicLink())return signature(current,stat);
        current=path.join(current,part);stat=await statPath(current);
    }
    async function walk(name,info){
        const status=signature(name,info);
        if(tree&&info?.isDirectory()&&!info.isSymbolicLink()){
            for(const child of (await readdir(name)).sort()){
                if(child.startsWith('.'))continue;
                const next=path.join(name,child);
                status.push(await walk(next,await statPath(next)));
            }
        }
        return status;
    }
    return walk(current,stat);
}
export async function watchPreview(raw,c,startServer){
    raw=raw??{};
    enableWatchMarkdown(raw);
    const sources=(c.collections??[c]).map(group=>group.source);
    const assets=new Set((c.collections??[c]).flatMap(group=>group.downloads.map(asset=>asset.source)));
    for(const group of c.collections??[c])for(const snippet of group.snippets?.values()??[])assets.add(snippet.source);
    for(const theme of [raw.theme,...(raw.collections??[]).map(group=>group.theme)]){
        if(!theme)continue;
        const logos=typeof theme.logo==='object'&&theme.logo?[theme.logo.light,theme.logo.dark]:[theme.logo];
        for(const name of [...logos,theme.favicon,...(Array.isArray(theme.css)?theme.css:[theme.css])]){
            if(typeof name==='string')assets.add(path.join(c.root,name));
        }
    }
    const conf=path.join(c.root,'lume.config.mjs');
    const fingerprint=(file,tree=false)=>fingerprintPath(c.root,file,tree);
    const initialConfig=JSON.stringify(await fingerprint(conf));
    const snapshot=async()=>JSON.stringify(await Promise.all([
        ...sources.map(file=>fingerprint(file,true)),...[...assets].map(file=>fingerprint(file))
    ]));
    const report=async()=>{
        const cache=watchMarkdown(raw);cache?.begin();
        const r=await build(raw,c.root);
        cache?.finish();
        console.log('Preview rebuilt: '+r.pages+' pages, '+r.assets+' assets. Open reading pages refresh automatically.');
    };
    // Capture before each build: an edit during building will be noticed on the next poll.
    let previous=await snapshot();
    await report();
    const server=await startServer();
    let timer,stopped=false,configWarned=false,retry=false,delay=500;
    const stop=()=>{stopped=true;clearTimeout(timer);server.close();};
    server.once('close',()=>{disableWatchMarkdown(raw);stopped=true;clearTimeout(timer);process.off('SIGINT',stop);process.off('SIGTERM',stop);});
    process.once('SIGINT',stop);process.once('SIGTERM',stop);
    async function poll(){
        try{
            if(JSON.stringify(await fingerprint(conf))!==initialConfig){
                if(!configWarned){console.warn('Configuration changed. Restart preview to apply it.');configWarned=true;}
                return;
            }
            configWarned=false;
            const current=await snapshot();
            if(current!==previous){previous=current;retry=true;delay=500;}
            if(retry){
                try{await report();retry=false;delay=500;}
                catch(error){
                    if(error.code==='LUME_BUILD_BUSY'){
                        if(delay===500)console.warn('Preview rebuild waiting for another build; will retry automatically.');
                        delay=Math.min(delay*2,4000);
                    }else{
                        retry=false;delay=500;
                        console.error('Preview rebuild failed: '+error.message);
                    }
                }
            }
        }catch(error){console.error('Preview could not scan sources: '+error.message);}
        finally{if(!stopped)timer=setTimeout(poll,delay);}
    }
    timer=setTimeout(poll,500);
}
