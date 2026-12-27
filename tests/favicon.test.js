import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,readFile,rm,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {build,check} from '../src/index.js';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const iconLink=/<link rel="icon"[^>]+>/g;

async function fixture(t){
    const root=await mkdtemp(path.join(tmpdir(),'lume-favicon-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    const write=async(name,bytes)=>{
        await mkdir(path.dirname(path.join(root,name)),{recursive:true});
        await writeFile(path.join(root,name),bytes);
    };
    const read=(name)=>readFile(path.join(root,'dist-docs',name),'utf8');
    return {root,write,read};
}

test('collection favicons inherit, replace or clear, and reuse the logo asset',async t=>{
    const {root,write,read}=await fixture(t);
    const png='png test payload',ico='ico test payload';
    const pngRoute='_lume/custom-'+hash(png)+'.png',icoRoute='_lume/custom-'+hash(ico)+'.ico';
    await write('branding/icon.PNG',png);
    await write('branding/logo.png',png);
    await write('branding/old.ico',ico);
    const collections=['stable','v1','v2','plain'].map(source=>({source,label:source,entry:'/'+source+'/'}));
    collections[1].theme={favicon:'branding/old.ico'};
    collections[3].theme={favicon:false};
    for(const {source} of collections)await write(source+'/index.md','# Welcome');
    const config={base:'/project/',collections,search:true,redirects:{'/old/':'/stable/'}};
    await build(config,root);
    const fixed=['404.html','old/index.html',...collections.map(({source})=>source+'/_search/index.html')];
    const before=await Promise.all(fixed.map(read));
    assert.equal((await build({...config,theme:{logo:'branding/logo.png',favicon:'branding/icon.PNG'}},root)).assets,2);
    const link=(route,type)=>'<link rel="icon" href="/project/'+route+'" type="'+type+'" />';
    for(const source of ['stable','v2']){
        assert.deepEqual((await read(source+'/index.html')).match(iconLink),[link(pngRoute,'image/png')]);
    }
    assert.deepEqual((await read('v1/index.html')).match(iconLink),[link(icoRoute,'image/vnd.microsoft.icon')]);
    assert.doesNotMatch(await read('plain/index.html'),iconLink);
    assert.equal(await read(pngRoute),png);
    assert.equal(await read(icoRoute),ico);
    assert.deepEqual(await Promise.all(fixed.map(read)),before);
});

test('favicon validation and output collisions preserve the successful build',async t=>{
    const {root,write,read}=await fixture(t);
    await write('docs/index.md','# Welcome');
    await write('branding/icon.png','icon');
    const config={theme:{favicon:'branding/icon.png'}};
    await build(config,root);
    const before=await read('index.html');
    await write('dist-docs/generated.png','output');
    await symlink(path.join(root,'branding'),path.join(root,'link'));
    await mkdir(path.join(root,'branding/folder.png'));
    for(const [favicon,error] of [
        [true,/Invalid theme asset/],['branding/icon.svg',/Invalid theme asset/],
        ['https://example.invalid/icon.png',/Invalid project path/],['../icon.png',/Invalid project path/],
        [path.join(root,'branding/icon.png'),/Invalid project path/],['link/icon.png',/Symlink/],
        ['branding/folder.png',/must be a project file/],['dist-docs/generated.png',/outside the output/],
        ['branding/missing.png',/ENOENT/]
    ]){
        await assert.rejects(check({theme:{favicon}},root),error);
    }
    await write('docs/_lume/CUSTOM-'+hash('icon').toUpperCase()+'.PNG','content asset');
    await assert.rejects(build(config,root),/Output collision/);
    assert.equal(await read('index.html'),before);
});
