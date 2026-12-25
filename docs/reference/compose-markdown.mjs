// Optional build-time recipe. It composes complete reviewed Markdown parts,
// not a template language, and never executes content or fetches URLs.
import assert from 'node:assert/strict';
import {readFile,writeFile,readdir,mkdir,lstat,rm,mkdtemp,rename} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const segment=s=>typeof s==='string'&&/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(s)&&!s.endsWith('.');
const mdPath=s=>typeof s==='string'&&s.split('/').every(segment)&&/\.md$/i.test(s);
const marker='.lume-parts.json';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const knownInclude=/<!--\s*(?:@+include\b|lume:include\b)|\{\{\s*#(?:include|rustdoc_include)\b|\{@include:|^\s*\.\.\s+include::|`include\s+[^`]+`/im;
async function localFile(dir,file){
    let current=dir;
    for(const item of file.split('/')){
        current=join(current,item);
        const info=await lstat(current);
        assert(!info.isSymbolicLink(),'Symlink is not allowed: '+file);
    }
    assert((await lstat(current)).isFile(),'Expected file: '+file);
    return current;
}
async function directory(dir){
    const info=await lstat(dir);
    assert(info.isDirectory()&&!info.isSymbolicLink(),'Expected real directory: '+dir);
}
async function inventory(dir,prefix=''){
    const files=[];
    for(const item of await readdir(join(dir,prefix),{withFileTypes:true})){
        assert(!item.isSymbolicLink(),'Symlink in generated directory: '+item.name);
        const file=prefix+item.name;
        if(item.isDirectory())files.push(file+'/',...await inventory(dir,file+'/'));
        else {assert(item.isFile(),'Unexpected generated entry: '+file);files.push(file);}
    }
    return files;
}
export async function compose(plan,inputDir,outputDir){
    assert(segment(inputDir)&&segment(outputDir)&&inputDir.toLowerCase()!==outputDir.toLowerCase(),'Use distinct direct-child input and generated directories');
    await directory(inputDir);
    assert(Array.isArray(plan)&&plan.length>0&&plan.length<=256,'Use a list of 1–256 page compositions');
    const pages=new Map(),cache=new Map(),names=new Set(),map={version:1,pages:{}};
    let totalBytes=0;
    for(const item of plan){
        assert(item&&mdPath(item.page)&&Array.isArray(item.parts)&&item.parts.length>0&&item.parts.length<=32&&item.parts.every(mdPath),'Each page needs a Markdown path and 1–32 Markdown parts');
        const lower=item.page.toLowerCase();
        assert(!names.has(lower)&&![...names].some(n=>n.startsWith(lower+'/')||lower.startsWith(n+'/')),'Colliding output page: '+item.page);
        names.add(lower);
        const blocks=[],ranges=[];let line=1;
        for(const part of item.parts){
            if(!cache.has(part)){
                const file=await localFile(inputDir,part),info=await lstat(file);
                assert(info.size<=256*1024,'Part exceeds 256 KiB: '+part);
                const bytes=await readFile(file);
                assert(bytes.length<=256*1024&&!bytes.includes(0),'Invalid or oversized part: '+part);
                const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes).replace(/\r\n?/g,'\n').replace(/\n+$/,'');
                assert(text.trim()&&!text.startsWith('\uFEFF')&&!/^---[ \t]*(?:\n|$)/.test(text),'Use nonempty ordinary Markdown without BOM/frontmatter: '+part);
                // Deliberately conservative; even examples of these known
                // include forms must stay outside composed parts.
                assert(!knownInclude.test(text),'Unexpanded include marker: '+part);
                cache.set(part,{text,sha256:sha(bytes)});
            }
            const source=cache.get(part),count=source.text.split('\n').length;
            ranges.push({file:inputDir+'/'+part,start:line,end:line+count-1,sourceStart:1,sha256:source.sha256});
            blocks.push(source.text);line+=count+1;
        }
        const body=blocks.join('\n\n')+'\n';
        totalBytes+=Buffer.byteLength(body);
        assert(totalBytes<=4*1024*1024,'Composed Markdown exceeds 4 MiB');
        pages.set(item.page,body);map.pages[item.page]=ranges;
    }
    // Check prior ownership before replacing anything. Staging also avoids
    // stale pages and directory/file collisions after a page is removed.
    let existed=true;
    try{await directory(outputDir);}catch(error){if(error.code==='ENOENT')existed=false;else throw error;}
    if(existed){
        const existing=await inventory(outputDir);
        if(existing.length){
            assert(existing.includes(marker),'Output is not owned by this recipe: '+outputDir);
            const prior=JSON.parse(await readFile(join(outputDir,marker),'utf8'));
            assert(prior.version===1&&prior.pages&&typeof prior.pages==='object'&&!Array.isArray(prior.pages),'Invalid source map');
            const previous=Object.keys(prior.pages);
            assert(previous.every(mdPath),'Invalid source map paths');
            const directories=new Set(previous.flatMap(file=>{const parts=file.split('/');return parts.slice(0,-1).map((_,i)=>parts.slice(0,i+1).join('/')+'/');}));
            assert(existing.every(f=>f===marker||previous.includes(f)||directories.has(f)),'Unexpected file or directory in composed output');
        }
    }
    const temp=await mkdtemp('.lume-parts-'),stage=join(temp,'next'),backup=join(temp,'previous');
    let saved=false;
    try{
        await mkdir(stage);
        for(const [file,body] of pages){await mkdir(join(stage,dirname(file)),{recursive:true});await writeFile(join(stage,file),body);}
        await writeFile(join(stage,marker),JSON.stringify(map,null,2)+'\n');
        if(existed){await rename(outputDir,backup);saved=true;}
        try{await rename(stage,outputDir);}
        catch(error){if(saved){await rename(backup,outputDir);saved=false;}throw error;}
        saved=false;
    } finally {
        // If rollback itself failed, preserve the prior output for recovery.
        if(!saved)await rm(temp,{recursive:true,force:true});
    }
    return map;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
    const [manifest,inputDir,outputDir]=process.argv.slice(2);
    assert(typeof manifest==='string'&&segment(manifest)&&/\.json$/i.test(manifest),'Use a local project-root JSON manifest');
    const plan=JSON.parse(await readFile(await localFile('.',manifest),'utf8'));
    await compose(plan,inputDir,outputDir);
}
