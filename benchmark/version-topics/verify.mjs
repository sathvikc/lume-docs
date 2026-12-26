// Replays the genuine, frozen ten-version Lume.js importer. The explicit
// groups are reviewed route lists, not inferred from filenames or titles.
import assert from 'node:assert/strict';
import {cp,mkdtemp,readdir,readFile,writeFile,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
const [baseline,candidate,root,sub,output]=process.argv.slice(2).map(x=>path.resolve(x));
assert.ok(baseline&&candidate&&root&&sub&&output&&process.env.PLAYWRIGHT_CORE&&process.env.CHROMIUM);
const groups=JSON.parse(await readFile(new URL('groups.json',import.meta.url),'utf8'));
const browser=fileURLToPath(new URL('browser.mjs',import.meta.url));
const expected=groups.flat().map(x=>x.slice(1)+'index.html').sort();
const sha=b=>createHash('sha256').update(b).digest('hex');
async function snapshot(dir,relative=''){
    const out={};for(const item of await readdir(path.join(dir,relative),{withFileTypes:true})){
        const name=path.join(relative,item.name);if(item.isDirectory())Object.assign(out,await snapshot(dir,name));
        else out[name]=sha(await readFile(path.join(dir,name)));
    }return out;
}
const run=(args,cwd)=>{
    const r=spawnSync(process.execPath,args,{cwd,encoding:'utf8',timeout:120000});
    assert.equal(r.status,0,r.stderr);return r.stdout;
};
const stripMenu=html=>html.replace(/<nav[^>]*class="versions[^"]*"[^>]*>[\s\S]*?<\/nav>/,'');
const receipts=[];
for(const [base,input] of [['/',root],['/lume-js/',sub]]){
    const project=await mkdtemp(path.join(os.tmpdir(),'lume-version-topics-'));
    try{
        await cp(path.join(input,'content'),path.join(project,'content'),{recursive:true});
        const original=await snapshot(path.join(project,'content')),config=(await import(pathToFileURL(path.join(input,'lume.config.mjs')))).default;
        assert.equal(config.base,base);assert.equal(config.collections.length,10);
        const out=path.join(project,'dist-docs'),configFile=path.join(project,'lume.config.mjs');
        await writeFile(configFile,'export default '+JSON.stringify(config));
        run([baseline,'check'],project);run([baseline,'build'],project);
        const before=await snapshot(out);const body=new Map();
        for(const file of expected)body.set(file,stripMenu(await readFile(path.join(out,file),'utf8')));
        const oldResult=path.join(project,'baseline-browser.json');run([browser,out,base,'baseline',oldResult],project);
        run([candidate,'check'],project);run([candidate,'build'],project);assert.deepEqual(await snapshot(out),before);
        await writeFile(configFile,'export default '+JSON.stringify({...config,versionTopics:groups}));
        run([candidate,'check'],project);run([candidate,'build'],project);const after=await snapshot(out);
        assert.deepEqual(Object.keys(after).sort(),Object.keys(before).sort());
        const changed=Object.keys(before).filter(k=>before[k]!==after[k]).sort();assert.deepEqual(changed,expected);
        for(const file of changed)assert.equal(stripMenu(await readFile(path.join(out,file),'utf8')),body.get(file));
        assert.deepEqual(await snapshot(path.join(project,'content')),original);
        const newResult=path.join(project,'enabled-browser.json');run([browser,out,base,'enabled',newResult],project);
        const row={base,files:Object.keys(before).length,defaultIdentical:true,changed,onlyPickerChanged:true,sourceUnchanged:true,baselineBrowser:JSON.parse(await readFile(oldResult,'utf8')),enabledBrowser:JSON.parse(await readFile(newResult,'utf8'))};
        receipts.push(row);console.log(JSON.stringify({base,files:row.files,changed:changed.length,menus:row.enabledBrowser.menus.length}));
    }finally{await rm(project,{recursive:true,force:true});}
}
await writeFile(output,JSON.stringify(receipts,null,2)+'\n');
