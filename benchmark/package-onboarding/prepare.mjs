// Read-only source migration fixture for the public MIT extension.
// Run only in an empty disposable docs project created by lume-docs init.
import assert from 'node:assert/strict';
import {mkdir,cp,readFile,writeFile,unlink} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import path from 'node:path';
const [source,project,base='/',variant='inline']=process.argv.slice(2);
assert.ok(['/','/copilot-cost-analyzer/'].includes(base)&&['unadapted','inline','linked'].includes(variant));
const S=path.resolve(source),P=path.resolve(project),ref='1a5ca8d024fe32b2098083c2f29260f34a2a287f',repo='sathvikc/copilot-cost-analyzer';
assert.equal(execFileSync('git',['-C',S,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),ref);
const expected={
 'README.md':'d6621ef90220eaefb230a5ef0b9ba7adb8fa8ecb',
 'CHANGELOG.md':'7211401d37fc0a6d8de16839622b8943c859e427',
 'LICENSE':'552065357fe77ff33ea9111efca7785e139e0d5c',
 'assets/icons/icon.png':'3b811aff3f51272635fac1f9b695595d37b5f0c5',
 'assets/screenshots/demo.gif':'5039ac9734e3d94fef2b71e05e9477a10229edad',
 'assets/screenshots/dashboard.png':'16aadf0d839443acbdfd13aac6c2808de08b3771',
 'assets/screenshots/session-cache.png':'3def291fac02b8f13a69d0cb2affb9f7f2d6a4f6',
 'assets/screenshots/session-conversation.png':'651dbca4f0bf3c1ed6b09d348e605a0ca6925d3f',
 'assets/screenshots/session-model-switch.png':'b7fe50a05a2317b9dc76fa011f145d01ceeddf89',
 'assets/screenshots/session-timeline.png':'862bc8a62c10bb58d01fbad4634cd558aa93216e'
};
const blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),sha=b=>createHash('sha256').update(b).digest('hex');
for(const [file,hash] of Object.entries(expected))assert.equal(blob(await readFile(path.join(S,file))),hash,file);
const docs=path.join(P,'docs'),placeholder=path.join(docs,'index.md');
try{
 // Remove only the exact scaffold the user created in this disposable folder.
 assert.equal(await readFile(placeholder,'utf8'),'# Welcome\n\nWrite your documentation here.\n');await unlink(placeholder);
}catch(e){if(e.code!=='ENOENT')throw e;}
const copied=[];
for(const file of Object.keys(expected).filter(f=>f!=='LICENSE')){
 const dest=path.join(docs,file);await mkdir(path.dirname(dest),{recursive:true});await cp(path.join(S,file),dest);copied.push(file);
}
const readme=path.join(docs,'README.md'),original=await readFile(readme,'utf8');
let content=original;
if(variant!=='unadapted'){
 // One exact reviewed HTML-to-Markdown conversion; no general HTML importer.
 const logo='<p align="center">\n  <img src="assets/icons/icon.png" width="128" alt="Copilot Cost Analyzer Logo">\n</p>';
 assert.equal(content.split(logo).length,2);content=content.replace(logo,'![Copilot Cost Analyzer Logo](assets/icons/icon.png)');
}
if(variant==='linked'){
 // Explicit author choice: the GIF stays available at its original asset
 // route, but the reading page needn't download 9.7 MiB automatically.
 const demo='![Demo](assets/screenshots/demo.gif)';assert.equal(content.split(demo).length,2);
 content=content.replace(demo,'[Watch the demo (GIF)](assets/screenshots/demo.gif)');
}
await writeFile(readme,content);
const config={title:'Copilot Cost Analyzer',source:'docs',base,siteUrl:'https://docs.example.invalid'+base,sitemap:true,headingIds:'github',search:'body',
 githubSource:{repository:repo,commit:ref,refs:['main'],externalFiles:['LICENSE']},
 theme:{brand:'Copilot Cost Analyzer',favicon:'docs/assets/icons/icon.png',links:[{text:'GitHub',href:'https://github.com/'+repo}]},
 navigation:[{title:'Package',open:true,pages:[{file:'README.md',title:'Overview',route:'/'},{file:'CHANGELOG.md',title:'Changelog',route:'/changelog/'}]}]};
await writeFile(path.join(P,'lume.config.mjs'),'export default '+JSON.stringify(config,null,2)+';\n');
console.log(JSON.stringify({source:ref,base,variant,copied,readmeOriginalSha:sha(original),readmeAdaptedSha:sha(content),copiedBytes:Object.fromEntries(await Promise.all(copied.map(async f=>[f,(await readFile(path.join(docs,f))).length])))},null,2));
