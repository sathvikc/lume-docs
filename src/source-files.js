import { lstat, readdir } from 'node:fs/promises';
import path from 'node:path';
const compare = (a,b) => a < b ? -1 : a > b ? 1 : 0;
const safeSegment = s => /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(s) && !s.endsWith('.');
const exists = async p => {try{return await lstat(p);}catch(e){if(e.code==='ENOENT')return null;throw e;}};
export const markdownType = /\.(?:md|markdown)$/i;
export const imageTypes = /\.(png|jpe?g|gif|webp|avif|ico)$/i;

export async function safePath(root, name) {
    if (typeof name !== 'string' || path.isAbsolute(name) || name.includes('\\') || !name.split('/').every(safeSegment)) throw new Error('Invalid project path: '+name);
    let current = root;
    for (const part of name.split('/')) {
        current = path.join(current,part);
        const info = await exists(current);
        if (info?.isSymbolicLink()) throw new Error('Symlink is not allowed: '+name);
    }
    return current;
}

export async function inventory(root, dir=root, observe) {
    const found=[];
    for(const ent of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>compare(a.name,b.name))) {
        if(ent.name.startsWith('.')){observe?.('hidden');continue;}
        observe?.('entry');
        if(!safeSegment(ent.name))throw new Error('Unsupported filename: '+ent.name);
        const f=path.join(dir,ent.name);
        if(ent.isSymbolicLink())throw new Error('Symlink is not allowed: '+f);
        if(ent.isDirectory())found.push(...await inventory(root,f,observe));
        else if(ent.isFile())found.push(path.relative(root,f).split(path.sep).join('/'));
        else observe?.('special');
    }
    return found;
}
// URL resolution silently clamps excess parent segments at the origin.
// Check the source-relative path first, including URL-encoded dot segments.
export function climbsAboveSource(file,value){
    const raw=value.split(/[?#]/,1)[0].replace(/%2e/ig,'.');
    const relative=raw.startsWith('/')?path.posix.normalize(raw.slice(1)):path.posix.join(path.posix.dirname(file),raw);
    return relative==='..'||relative.startsWith('../');
}
export const assetTypes = file => imageTypes.test(file)||/\.(pdf|txt)$/i.test(file);
