// Verify the actual versioned documentation corpus using a packed CLI.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {execFileSync,spawn} from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {importAll} from './import-all.mjs';

const args=process.argv.slice(2);
if(args.length!==3)throw Error('Usage: node verify-discovery.mjs <Lume.js checkout> <original build> <packed CLI>');
const [checkout,originalSite,cli]=args.map(p=>path.resolve(p));
const {parse}=await import(pathToFileURL(path.join(checkout,'node_modules/parse5/dist/index.js')));
const attr=(node,name)=>node.attrs?.find(a=>a.name===name)?.value;
function descendants(node){return (node.childNodes??[]).flatMap(child=>[child,...descendants(child)]);}
function metadata(html){
    const nodes=descendants(parse(html));
    return {canonical:nodes.filter(n=>n.tagName==='link'&&attr(n,'rel')==='canonical').map(n=>attr(n,'href')),
        noindex:nodes.some(n=>n.tagName==='meta'&&attr(n,'name')==='robots'&&attr(n,'content')==='noindex')};
}
// Use a real independent XML parser; Python is for this verification recipe only.
function readSitemap(file){
    return JSON.parse(execFileSync('python3',['-c',`import sys,json,xml.etree.ElementTree as E
ns='{http://www.sitemaps.org/schemas/sitemap/0.9}'
root=E.parse(sys.argv[1]).getroot()
assert root.tag==ns+'urlset'
assert all(n.tag==ns+'url' and len(n.findall(ns+'loc'))==1 for n in root)
print(json.dumps([n.find(ns+'loc').text for n in root]))`,file],{encoding:'utf8'}));
}
const original=readSitemap(path.join(originalSite,'sitemap.xml'));
const tmp=await mkdtemp(path.join(os.tmpdir(),'lume-discovery-'));
try{
 for(const base of ['/','/lume-js/']){
    const cwd=path.join(tmp,base==='/'?'root':'subpath'),siteUrl='https://docs.example.invalid'+base;
    const cfg=await importAll(checkout,originalSite,cwd,base);
    Object.assign(cfg,{siteUrl,sitemap:true,search:true});
    await writeFile(path.join(cwd,'lume.config.mjs'),'export default '+JSON.stringify(cfg));
    for(const command of ['check','build'])execFileSync(process.execPath,[cli,command],{cwd,stdio:'inherit'});
    const out=path.join(cwd,'dist-docs'),read=f=>readFile(path.join(out,f),'utf8');
    const manifest=JSON.parse(await read('manifest.json'));
    const sitemap=readSitemap(path.join(out,'sitemap.xml'));
    const expected=[],seen=new Set();let noindex=0;
    for(const collection of cfg.collections){
        for(const page of collection.navigation.flatMap(s=>s.pages)){
            const url=new URL(page.route.slice(1),siteUrl).href;
            const meta=metadata(await read(page.route.slice(1)+'index.html'));
            assert.deepEqual(meta.canonical,[url],page.route);
            assert.equal(meta.noindex,collection.noindex,page.route);
            assert.ok(!seen.has(url));seen.add(url);
            if(collection.noindex)noindex++;else expected.push(url);
        }
        const search=metadata(await read(collection.entry.slice(1)+'_search/index.html'));
        assert.equal(search.noindex,true);
    }
    assert.equal(seen.size,403);assert.equal(manifest.length,seen.size);
    assert.equal(expected.length,47);assert.equal(noindex,356);
    assert.deepEqual(sitemap,expected.sort());
    const originalDocs=original.map(url=>new URL(url).pathname).filter(p=>p.startsWith('/lume-js/docs/'));
    assert.deepEqual(sitemap.map(url=>'/lume-js/'+new URL(url).pathname.slice(base.length)).sort(),originalDocs.sort());
    for(const [from,target] of Object.entries(cfg.redirects)){
        const page=target.split('#')[0],meta=metadata(await read(from.slice(1)+'index.html'));
        assert.deepEqual(meta,{canonical:[new URL(page.slice(1),siteUrl).href],noindex:true});
        assert.ok(!sitemap.includes(new URL(from.slice(1),siteUrl).href));
    }
    const child=spawn(process.execPath,[cli,'preview','4212'],{cwd,stdio:['ignore','pipe','inherit']});
    try{
        await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('exit',reject);});
        const origin='http://127.0.0.1:4212';
        const response=await fetch(origin+base+'sitemap.xml');
        assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/^application\/xml/);
        assert.equal(await response.text(),await read('sitemap.xml'));
        for(const url of sitemap){
            const result=await fetch(origin+new URL(url).pathname);assert.equal(result.status,200);
            assert.deepEqual(metadata(await result.text()),{canonical:[url],noindex:false});
        }
    }finally{child.kill();await new Promise(resolve=>child.once('exit',resolve));}
    // Disabling discovery replaces the owned site, not just its pages.
    cfg.sitemap=false;await writeFile(path.join(cwd,'lume.config.mjs'),'export default '+JSON.stringify(cfg));
    execFileSync(process.execPath,[cli,'build'],{cwd,stdio:'inherit'});
    await assert.rejects(read('sitemap.xml'),{code:'ENOENT'});
    console.log('PASS discovery',base,seen.size,'canonical pages',sitemap.length,'sitemap-listed pages',noindex,'noindex pages',Object.keys(cfg.redirects).length,'redirects',cfg.collections.length,'noindex search pages; original sitemap has',original.length,'total URLs including',originalDocs.length,'doc URLs');
 }
}finally{await rm(tmp,{recursive:true,force:true});}
