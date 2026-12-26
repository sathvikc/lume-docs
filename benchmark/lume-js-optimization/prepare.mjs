// Disposable same-input fixtures. No source repository modifications.
import assert from 'node:assert/strict';
import {cp,mkdir,readFile,writeFile,symlink} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const [versionedRoot,versionedSub,localeRoot,localeSub,baselineOwn,candidateOwn,oldCli,newCli,work]=process.argv.slice(2).map(p=>path.resolve(p));
await mkdir(work);
const build=(cli,project,base)=>{
 const env={...process.env,LUME_DOCS_BASE:base};delete env.LUME_DOCS_SITE_URL;
 for(const action of ['check','build']){const r=spawnSync(process.execPath,[cli,action],{cwd:project,env,encoding:'utf8',timeout:120000});assert.equal(r.status,0,r.stderr+r.stdout);}
};
const cases=[];
for(const [base,source,locale] of [['/',versionedRoot,localeRoot],['/lume-js/',versionedSub,localeSub]]){
 const baseName=base==='/'?'root':'sub';
 for(const mode of ['default','search','copy','localized']){
  const root=path.join(work,baseName+'-'+mode);await mkdir(root);
  for(const [version,cli] of [['baseline',oldCli],['candidate',newCli]]){
   const project=path.join(root,version);await mkdir(project);
   if(mode==='localized'){
    for(const f of ['ja','ar','ja-title','lume.config.mjs'])await cp(path.join(locale,f),path.join(project,f),{recursive:true});
   }else{
    await cp(path.join(source,'content'),path.join(project,'content'),{recursive:true});
    const cfg=structuredClone((await import(pathToFileURL(path.join(source,'lume.config.mjs')).href)).default);
    cfg.search=mode!=='default';
    for(const c of cfg.collections){delete c.search;}
    if(mode!=='default'){cfg.collections[0].search='body';cfg.collections[2].search='body-words';}
    if(mode==='copy')cfg.theme={...cfg.theme,copyCode:true};
    await writeFile(path.join(project,'lume.config.mjs'),'export default '+JSON.stringify(cfg,null,2)+';\n');
   }
   build(cli,project,base);
  }
  cases.push({base,mode,dir:baseName+'-'+mode});
 }
 const root=path.join(work,baseName+'-clipboard');await mkdir(root);
 for(const [version,cli] of [['baseline',oldCli],['candidate',newCli]]){
  const project=path.join(root,version);await mkdir(path.join(project,'docs'),{recursive:true});
  await writeFile(path.join(project,'docs/index.md'),'# Copy تجربة\n\n```js\nconst x = "<tag>&中文";\n```\n\n```text\nabc 123\n```\n\n<details>\n<summary>Show code</summary>\n\n```js\nconst hidden = 1;\n```\n\n</details>\n');
  const config={base,lang:'ar',dir:'rtl',theme:{copyCode:true},messages:{copyCode:'نسخ',codeCopied:'تم النسخ',copyFailed:'فشل النسخ'}};
  await writeFile(path.join(project,'lume.config.mjs'),'export default '+JSON.stringify(config,null,2)+';\n');build(cli,project,base);
 }
 cases.push({base,mode:'clipboard',dir:baseName+'-clipboard'});
}
for(const base of ['/','/lume-docs/']){
 const baseName=base==='/'?'root':'sub',root=path.join(work,baseName+'-own');await mkdir(root);
 for(const [version,cli,source] of [['baseline',oldCli,baselineOwn],['candidate',newCli,candidateOwn]]){
  const project=path.join(root,version);await mkdir(project);
  for(const f of ['content','site','lume.config.mjs'])await cp(path.join(source,f),path.join(project,f),{recursive:true});
  await cp(path.join(source,'vendor','lume-js'),path.join(project,'vendor','lume-js'),{recursive:true}).catch(e=>{if(e.code!=='ENOENT')throw e;});
  await symlink(path.resolve(cli,'../../..'),path.join(project,'node_modules'));
  build(cli,project,base);
 }
 cases.push({base,mode:'own',dir:baseName+'-own'});
}
await writeFile(path.join(work,'cases.json'),JSON.stringify(cases,null,2)+'\n');
