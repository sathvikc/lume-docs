import { lstat, readFile, mkdtemp, rename, rm } from 'node:fs/promises';
import path from 'node:path';

const exists = async p => {try{return await lstat(p);}catch(e){if(e.code==='ENOENT')return null;throw e;}};
export const marker = '.lume-docs-output';
export const markerText = 'lume-docs\n';

// Ownership protects ordinary project mistakes, not hostile concurrent
// modifications to the local filesystem.
export async function ownedOutput(outDir) {
    // exists() uses lstat, so a symlink is never an owned directory.
    const info = await exists(outDir);
    if (!info) return null;
    const markerPath = path.join(outDir, marker);
    if (!info.isDirectory() ||
        !(await exists(markerPath))?.isFile() ||
        await readFile(markerPath, 'utf8') !== markerText) {
        throw new Error('Refusing to replace a directory not created by Lume Docs: '+outDir);
    }
    return info;
}

function sameOutput(before, after) {
    return before === null ? after === null :
        after !== null && before.dev === after.dev && before.ino === after.ino;
}

// Filesystem move is injectable here solely to test the rollback path without
// relying on timing a real filesystem race. Public build never overrides it.
export async function replaceOutput(root,outDir,stage,old,move=rename) {
    let backup;
    if(!sameOutput(old,await ownedOutput(outDir))) throw new Error('Output changed during build; not replacing it');
    if(old){
        backup=await mkdtemp(path.join(root,'.lume-old-'));
        try {
            if(!sameOutput(old,await ownedOutput(outDir)))throw new Error('Output changed during build; not replacing it');
            await move(outDir,path.join(backup,'site'));
        }
        catch(e) { await rm(backup,{recursive:true,force:true}); backup=undefined; throw e; }
    }
    try {
        if(await exists(outDir))throw new Error('Output appeared during build; not replacing it');
        await move(stage,outDir);

    } catch(e) {
        if(backup){
            // Leave the previous site available for manual recovery rather
            // than overwrite an unexpected output directory.
            try {
                if(await exists(outDir))throw new Error('Output conflict');
                await move(path.join(backup,'site'),outDir);
                await rm(backup,{recursive:true,force:true});
                backup=undefined;
            } catch {
                throw new Error('Build could not replace output; previous site preserved at '+path.join(backup,'site'),{cause:e});
            }
        }
        throw e;
    }
    if(backup)await rm(backup,{recursive:true,force:true});
}
