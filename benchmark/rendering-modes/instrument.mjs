// Research-only module in a disposable installed package. Pin exact source;
// reuse the production prepare/layout and non-reading emitter, not a fork.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';

const packageDir=path.resolve(process.argv[2]),file=path.join(packageDir,'src/index.js');
const source=await readFile(file,'utf8');
assert.equal(createHash('sha256').update(source).digest('hex'),'121ad708a5d740cedecd8cbd8ffc72a34dd93ad16ec3aa9b6061041fe5a8232f');
const start=source.indexOf('        for(const asset of assets){if(asset.download)');
const end=source.indexOf('        // Staging remains private until the static site is complete.',start);
assert.ok(start>0&&end>start);
const transfer='for(const asset of assets){if(asset.download){await write(asset.route.slice(1),asset.bytes);continue;}const dest=path.join(stage,asset.route.slice(1));await mkdir(path.dirname(dest),{recursive:true});await copyFile(asset.source,dest);}';
const emitter=source.slice(start,end).replace(transfer,'for(const asset of assets)await write(asset.route.slice(1),asset.download?asset.bytes:await readFile(asset.source));');
assert.ok(!emitter.includes('stage')&&!emitter.includes('copyFile')&&!emitter.includes('writeFile'));
const extra=`
export async function researchSnapshot(config,cwd){
    const {c,pages,assets,redirects,collections,unavailableLinks,themeAssets,searches,sitemap,legacy}=await prepare(config,cwd);
    const reading=new Map(),shared=new Map();
    const write=async(file,data)=>{if(shared.has(file)||reading.has(file))throw Error('Duplicate proof output');shared.set(file,Buffer.from(data));};
    for(const group of collections)for(const page of group.pages){
        const file=page.route.slice(1)+'index.html';
        reading.set(file,()=>Buffer.from(layout(group.c,page,group.pages,collections,page.route==='/'?legacy?.script:undefined)));
    }
${emitter}
    return {base:c.base,reading,shared,redirects:new Map(redirects),unavailableLinks};
}
`;
await writeFile(path.join(packageDir,'src/research-snapshot.mjs'),source+'\n'+extra,{flag:'wx'});
