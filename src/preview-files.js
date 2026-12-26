import { lstat,readFile,realpath } from 'node:fs/promises';
import { createHash,randomUUID } from 'node:crypto';
import path from 'node:path';
import { ownedOutput,marker } from './output.js';

const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const identity=({dir,mark})=>[dir.dev,dir.ino,mark.dev,mark.ino,mark.mtimeNs].join(':');
const same=(a,b)=>!!a&&!!b&&identity(a)===identity(b);
const owner=async root=>{
    try{
        const dir=await ownedOutput(root);
        if(!dir)return null;
        const mark=await lstat(path.join(root,marker),{bigint:true});
        if(!mark.isFile())return null;
        return {dir,mark};
    }catch{return null;}
};
const locked=async lock=>{try{const stat=await lstat(lock);return stat.isDirectory()&&!stat.isSymbolicLink();}catch{return false;}};

// Stage directories and their ownership marker are newly created; rollback
// restores the same directory and unchanged marker mtime/inode. The marker
// avoids depending on a platform's directory birth-time support. Salt this
// identity per preview session instead of exposing filesystem metadata.
export function previewRevision(){
    const salt=randomUUID();
    return stat=>createHash('sha256').update(salt+':'+identity(stat)).digest('hex');
}

async function readPage(full,head){
    if((await lstat(full)).isDirectory())full=path.join(full,'index.html');
    if(await realpath(full)!==full||!(await lstat(full)).isFile())throw Error('Unavailable preview file');
    const extension=path.extname(full);
    return {extension,data:head&&extension==='.html'?undefined:await readFile(full)};
}
async function readFallback(root){
    try{
        const file=path.join(root,'404.html');
        if(await realpath(file)===file&&(await lstat(file)).isFile())return await readFile(file);
    }catch{}
}

// Only for a valid, already-contained watched-preview path. Successful
// reads from a stable owned output stay fast even while a build prepares
// its stage. A miss or changed owner during the two-rename commit needs a
// bounded retry, including a build run by another CLI process. Never read
// a backup/stage directory or try to serve a partially validated result.
export async function readWatched(root,full,lock,head,revision,waitMs=5000){
    const deadline=performance.now()+waitMs;
    let retried=false;
    const read=async()=>{try{return await readPage(full,head);}catch{return undefined;}};
    const result=(page,generation)=>({status:200,...page,revision:page.extension==='.html'?revision(generation):undefined});
    for(;;){
        const before=await owner(root);
        const page=before?await read():undefined;
        const after=await owner(root);
        const stable=same(before,after);
        if(stable&&page)return result(page,after);

        // A second attempt also covers a swap/rollback finishing between
        // the failed read and lock inspection. No real miss is inferred
        // solely from an ENOENT observed during a build.
        if(retried&&!await locked(lock)){
            if(stable){
                // The last read might itself have crossed a completed
                // rollback with the same before/after identity. Confirm
                // the miss again after observing the lock is gone.
                const confirmed=await read();
                const generation=await owner(root);
                if(same(after,generation)){
                    if(confirmed)return result(confirmed,generation);
                    if(!await locked(lock)){
                        const data=await readFallback(root);
                        if(same(generation,await owner(root))&&!await locked(lock))
                            return {status:404,extension:'.html',data,revision:data&&head?revision(generation):undefined};
                    }
                }
            }else if(!before&&!after&&!await owner(root)&&!await locked(lock)){
                return {status:404,extension:'.html'};
            }
        }
        if(performance.now()>=deadline)return {status:503,extension:'.html'};
        retried=true;
        await pause(50);
    }
}
