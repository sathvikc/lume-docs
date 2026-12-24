import { lstat,readdir } from 'node:fs/promises';
import path from 'node:path';
import { build } from './index.js';

// Poll metadata rather than depend on the platform's recursive watch support.
// Do not descend into symlinks or scan the repository, output, or node_modules.
async function fingerprint(file,tree=false){
    let stat;
    try{stat=await lstat(file,{bigint:true});}
    catch(e){if(e.code==='ENOENT'||e.code==='ENOTDIR')return ['missing',file];throw e;}
    const status=[file,String(stat.ino),String(stat.size),String(stat.mtimeNs),String(stat.ctimeNs),String(stat.mode)];
    if(tree&&stat.isDirectory()&&!stat.isSymbolicLink()){
        for(const name of (await readdir(file)).sort()){
            if(!name.startsWith('.'))status.push(await fingerprint(path.join(file,name),true));
        }
    }
    return status;
}
export async function watchPreview(raw,c,startServer){
    raw=raw??{};
    const sources=(c.collections??[c]).map(group=>group.source);
    const assets=new Set();
    for(const theme of [raw.theme,...(raw.collections??[]).map(group=>group.theme)]){
        if(!theme)continue;
        for(const name of [theme.logo,...(Array.isArray(theme.css)?theme.css:[theme.css])]){
            if(typeof name==='string')assets.add(path.join(c.root,name));
        }
    }
    const conf=path.join(c.root,'lume.config.mjs');
    const initialConfig=JSON.stringify(await fingerprint(conf));
    const snapshot=async()=>JSON.stringify(await Promise.all([
        ...sources.map(file=>fingerprint(file,true)),...[...assets].map(file=>fingerprint(file))
    ]));
    const report=async()=>{const r=await build(raw,c.root);console.log('Preview rebuilt: '+r.pages+' pages, '+r.assets+' assets. Refresh your browser.');};
    // Capture before each build: an edit during building will be noticed on the next poll.
    let previous=await snapshot();
    await report();
    const server=await startServer();
    let timer,stopped=false,configWarned=false;
    const stop=()=>{stopped=true;clearTimeout(timer);server.close();};
    server.once('close',()=>{stopped=true;clearTimeout(timer);process.off('SIGINT',stop);process.off('SIGTERM',stop);});
    process.once('SIGINT',stop);process.once('SIGTERM',stop);
    async function poll(){
        try{
            if(JSON.stringify(await fingerprint(conf))!==initialConfig){
                if(!configWarned){console.warn('Configuration changed. Restart preview to apply it.');configWarned=true;}
                return;
            }
            configWarned=false;
            const current=await snapshot();
            if(current!==previous){
                previous=current;
                try{await report();}
                catch(error){console.error('Preview rebuild failed; keeping the last successful site: '+error.message);}
            }
        }catch(error){console.error('Preview could not scan sources: '+error.message);}
        finally{if(!stopped)timer=setTimeout(poll,500);}
    }
    timer=setTimeout(poll,500);
}
