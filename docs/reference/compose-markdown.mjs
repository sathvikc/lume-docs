// Optional build-time recipe. It composes complete reviewed Markdown parts,
// not a template language, and never executes content or fetches URLs.
import assert from 'node:assert/strict';
import {readFile,writeFile,readdir,mkdir,lstat,rm,mkdtemp,rename} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const segment=s=>typeof s==='string'&&/^[A-Za-z0-9_][A-Za-z0-9_.-]*$(?![\s\S])/.test(s)&&!s.endsWith('.');
const mdPath=s=>typeof s==='string'&&s.split('/').every(segment)&&/\.md$/i.test(s);
const marker='.lume-parts.json';
const exactKeys=(value,keys)=>value!==null&&typeof value==='object'&&Object.getPrototypeOf(value)===Object.prototype&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const hashValue=value=>typeof value==='string'&&value.length===64&&/^[0-9a-f]{64}$/.test(value);
// The path grammar is ASCII-only. Check every prefix, not just complete
// filenames, so directory casing cannot collapse on case-insensitive disks.
function registerPath(names,file){
    const parts=file.split('/');
    for(let i=1;i<=parts.length;i++){
        const path=parts.slice(0,i).join('/'),key=path.toLowerCase(),leaf=i===parts.length;
        const old=names.get(key);
        assert(!old||(!leaf&&!old.leaf&&old.path===path),'Colliding output path: '+file);
        names.set(key,{path,leaf});
    }
}
function validateSourceMap(prior){
    assert(exactKeys(prior,['version','pages'])&&prior.version===2&&prior.pages&&Object.getPrototypeOf(prior.pages)===Object.prototype,'Invalid or obsolete source map; use a new output directory');
    const previous=Object.keys(prior.pages),names=new Map();
    assert(previous.length>0&&previous.length<=256&&previous.every(mdPath),'Invalid source map paths');
    for(const file of previous){
        registerPath(names,file);
        const entry=prior.pages[file];
        assert(exactKeys(entry,['sha256','ranges'])&&hashValue(entry.sha256)&&Array.isArray(entry.ranges)&&entry.ranges.length>0&&entry.ranges.length<=32,'Invalid source map entry: '+file);
        let start=1;
        for(const range of entry.ranges){
            assert(exactKeys(range,['file','start','end','sourceStart','sha256'])&&mdPath(range.file)&&range.file.includes('/')&&range.start===start&&Number.isSafeInteger(range.end)&&range.end>=start&&range.end<=4*1024*1024&&range.end-start<256*1024&&range.sourceStart===1&&hashValue(range.sha256),'Invalid source map range: '+file);
            start=range.end+2;
        }
    }
    return names;
}
async function verifyOwnedOutput(dir,existing){
    assert(existing.includes(marker),'Output is not owned by this recipe: '+dir);
    const markerPath=join(dir,marker);
    assert((await lstat(markerPath)).size<=8*1024*1024,'Oversized source map');
    const prior=JSON.parse(await readFile(markerPath,'utf8')),names=validateSourceMap(prior);
    const expected=[marker,...[...names.values()].map(({path,leaf})=>leaf?path:path+'/')].sort();
    assert(existing.length===expected.length&&existing.sort().every((file,i)=>file===expected[i]),'Unexpected or missing file or directory in composed output');
    let total=0;
    for(const [file,entry] of Object.entries(prior.pages)){
        const path=join(dir,file),info=await lstat(path);
        total+=info.size;
        assert(total<=4*1024*1024,'Oversized generated output');
        const bytes=await readFile(path);
        assert(bytes.length===info.size&&sha(bytes)===entry.sha256,'Generated file changed; refusing replacement: '+file);
        const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
        assert(!text.includes('\r')&&!text.includes('\0')&&!text.startsWith('\uFEFF')&&text.endsWith('\n'),'Invalid generated file: '+file);
        const lines=text.slice(0,-1).split('\n');
        for(const range of entry.ranges.slice(0,-1))assert(lines[range.end]==='','Invalid source map separator: '+file);
        assert(lines.length===entry.ranges.at(-1).end,'Invalid source map line count: '+file);
    }
}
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
    const pages=new Map(),cache=new Map(),names=new Map(),map={version:2,pages:{}};
    let totalBytes=0;
    for(const item of plan){
        assert(item&&mdPath(item.page)&&Array.isArray(item.parts)&&item.parts.length>0&&item.parts.length<=32&&item.parts.every(mdPath),'Each page needs a Markdown path and 1–32 Markdown parts');
        registerPath(names,item.page);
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
        pages.set(item.page,body);map.pages[item.page]={sha256:sha(body),ranges};
    }
    const mapText=JSON.stringify(map,null,2)+'\n';
    assert(Buffer.byteLength(mapText)<=8*1024*1024,'Oversized source map');
    // Check prior ownership before replacing anything. Staging also avoids
    // stale pages and directory/file collisions after a page is removed.
    let existed=true;
    try{await directory(outputDir);}catch(error){if(error.code==='ENOENT')existed=false;else throw error;}
    if(existed){
        const existing=await inventory(outputDir);
        await verifyOwnedOutput(outputDir,existing);
    }
    const temp=await mkdtemp('.lume-parts-'),stage=join(temp,'next'),backup=join(temp,'previous');
    let saved=false;
    try{
        await mkdir(stage);
        for(const [file,body] of pages){await mkdir(join(stage,dirname(file)),{recursive:true});await writeFile(join(stage,file),body);}
        await writeFile(join(stage,marker),mapText);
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
