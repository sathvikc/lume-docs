// Static, installed-package smoke test for the released corpus, not a browser test.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile,mkdtemp,rm,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import os from 'node:os';
import path from 'node:path';
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import {visit} from 'unist-util-visit';
import {importRelease28,releaseVersions,releaseCommit} from './import-release-28.mjs';

const args=process.argv.slice(2);
if(args.length!==3)throw Error('Usage: node verify-release-28.mjs <Lume.js checkout> <original build> <installed CLI>');
const [checkout,originalSite,cli]=args.map(p=>path.resolve(p));
const {parse}=await import(pathToFileURL(createRequire(path.join(checkout,'package.json')).resolve('parse5')));
const git=(...a)=>execFileSync('git',['-C',checkout,...a],{maxBuffer:8*1024*1024});
const hash=b=>createHash('sha256').update(b).digest('hex');
const parser=unified().use(remarkParse).use(remarkGfm);
const attr=(node,key)=>node?.attrs?.find(a=>a.name===key)?.value;
const descendants=node=>(node.childNodes??[]).flatMap(n=>[n,...descendants(n)]);
const text=node=>node.nodeName==='#text'?node.value:(node.childNodes??[]).map(text).join('');
const article=tree=>descendants(tree).find(n=>n.tagName==='article');
const load=async(root,route)=>parse(await readFile(path.join(root,route,'index.html'),'utf8'));
const origin='https://docs.example.invalid';
const temp=await mkdtemp(path.join(os.tmpdir(),'lume-release28-'));
try{
 for(const base of ['/','/lume-js/']){
    const dest=path.join(temp,base==='/'?'root':'subpath');
    const config=await importRelease28(checkout,originalSite,dest,base);
    for(const command of ['check','build'])execFileSync(process.execPath,[cli,command],{cwd:dest,stdio:'inherit'});
    const out=path.join(dest,'dist-docs'), basePath=base.slice(0,-1);
    const provenance=JSON.parse(await readFile(path.join(dest,'source-manifest.json'),'utf8'));
    const catalogue=JSON.parse(await readFile(path.join(dest,'versions-catalogue.json'),'utf8'));
    const notes=JSON.parse(await readFile(path.join(dest,'changelog-source.json'),'utf8'));
    assert.equal(catalogue.commit,releaseCommit);assert.equal(notes.commit,releaseCommit);
    assert.equal(catalogue.rows.length,10);assert.equal(catalogue.rows[0].version,'2.8.0 (latest)');
    assert.equal(catalogue.rows[1].version,'2.7.0');
    assert.ok(!catalogue.rows.some(r=>r.version==='main'||r.released==='Unreleased'));
    assert.ok(!await readdir(path.join(out,'docs')).then(a=>a.includes('next')));
    for(const source of [...catalogue.sources,...notes.sources])assert.equal(hash(git('show',releaseCommit+':'+source.path)),source.sha256);
    assert.equal(hash(await readFile(path.join(dest,catalogue.generatedMarkdown.path))),catalogue.generatedMarkdown.sha256);
    for(const page of notes.pages)assert.equal(hash(await readFile(path.join(dest,page.path))),page.sha256);
    const manifest=JSON.parse(await readFile(path.join(out,'manifest.json'),'utf8'));
    assert.equal(manifest.length,406);
    const groups=config.collections.filter(c=>c.versioned!==false).map(c=>({c,pages:c.navigation.flatMap(s=>s.pages)}));
    assert.equal(groups.length,10);assert.deepEqual(manifest.filter(p=>p.route.startsWith('/docs/')).map(p=>p.route),groups.flatMap(g=>g.pages.map(p=>p.route)));
    const targets=new Map(), hrefs=new Set(), pinned=new Set();
    let codeCount=0,headingCount=0,selectorCount=0,unavailableCount=0,sourceCount=0,originalLinkCount=0;
    for(const [i,{c,pages}] of groups.entries()){
        const v=releaseVersions[i], original=JSON.parse(await readFile(path.join(originalSite,v.prefix,'search.json'),'utf8'));
        assert.deepEqual(pages.map(p=>'/lume-js'+p.route),original.map(p=>p.url));
        assert.equal(provenance.collections[i].commit,v.commit);
        for(const [j,p] of pages.entries()){
            const source=git('show',v.commit+':'+p.file);
            assert.equal(hash(source),provenance.collections[i].files[j].sha256);
            assert.deepEqual(await readFile(path.join(dest,c.source,p.file)),source);sourceCount++;
            const tree=await load(out,p.route), all=descendants(tree), content=article(tree), nodes=descendants(content);
            const code=[];visit(parser.parse(source.toString()),'code',n=>{code.push(n.value+'\n');});
            const actual=nodes.filter(n=>n.tagName==='pre').map(n=>descendants(n).find(k=>k.tagName==='code')).filter(Boolean).map(text);
            assert.deepEqual(actual,code,p.route+' code');codeCount+=code.length;
            assert.equal(text(nodes.find(n=>n.tagName==='h1')),original[j].title);
            const ids=all.map(n=>attr(n,'id')).filter(id=>id!==undefined);
            assert.equal(ids.length,new Set(ids).size,p.route+' unique ids');
            const oldNodes=descendants(article(await load(originalSite,p.route)));
            for(const n of oldNodes.filter(n=>/^h[1-6]$/.test(n.tagName))){
                assert.ok(ids.includes(attr(n,'id')),p.route+' heading '+attr(n,'id'));headingCount++;
            }
            const actualLinks=new Set(nodes.filter(n=>n.tagName==='a').map(n=>attr(n,'href')));
            for(const href of oldNodes.filter(n=>n.tagName==='a').map(n=>attr(n,'href'))){
                if(href?.startsWith('/lume-js/docs/')||href==='/lume-js/changelog/'){
                    assert.ok(actualLinks.has(basePath+href.slice('/lume-js'.length)),p.route+' upstream link '+href);originalLinkCount++;
                }
            }
            for(const [,id] of original[j].headings)assert.ok(ids.includes(id),p.route+' search heading '+id);
            assert.equal(all.some(n=>n.tagName==='script'),false);
            assert.equal(all.some(n=>n.tagName==='meta'&&attr(n,'name')==='robots'&&attr(n,'content')==='noindex'),c.noindex);
            const nav=all.find(n=>attr(n,'aria-label')==='Documentation versions');
            const links=descendants(nav).filter(n=>n.tagName==='a');
            assert.equal(links.length,10);
            for(const [k,g] of groups.entries()){
                const matching=g.pages.find(o=>o.file===p.file);
                assert.equal(attr(links[k],'href'),basePath+(matching?.route??g.c.entry));
                assert.equal(text(links[k]),g.c.label+(matching?'':' (introduction)'));
                assert.equal(attr(links[k],'aria-current'),k===i?'page':undefined);selectorCount++;
            }
            unavailableCount+=all.filter(n=>attr(n,'class')==='unavailable-link').length;
            assert.ok(all.some(n=>attr(n,'href')==='https://github.com/sathvikc/lume-js/blob/'+v.commit+'/'+p.file));
        }
    }
    assert.equal(sourceCount,403);assert.equal(unavailableCount,3);
    for(const {route} of manifest){
        const nodes=descendants(await load(out,route)), url=origin+basePath+route;
        targets.set(url,new Set(nodes.map(n=>attr(n,'id')).filter(Boolean)));
        for(const n of nodes.filter(n=>n.tagName==='a')){
            const raw=attr(n,'href');if(!raw)continue;
            const target=new URL(raw,url);
            if(target.origin===origin)hrefs.add(target.href);
            const m=/^https:\/\/github\.com\/sathvikc\/lume-js\/blob\/([0-9a-f]{40})\/([^#]+)(?:#.*)?$/.exec(target.href);
            if(m)pinned.add(m[1]+':'+decodeURIComponent(m[2]));
        }
    }
    for(const href of hrefs){
        const target=new URL(href),fragment=decodeURIComponent(target.hash.slice(1));target.hash='';
        assert.ok(targets.has(target.href),'missing target '+href);
        assert.ok(!fragment||targets.get(target.href).has(fragment),'missing fragment '+href);
    }
    for(const target of pinned)git('cat-file','-e',target);
    const redirects=JSON.parse(await readFile(path.join(out,'redirects.json'),'utf8'));
    assert.deepEqual(redirects,Object.fromEntries(Object.entries(config.redirects).map(([f,t])=>[f,basePath+t])));
    assert.equal(Object.keys(redirects).length,46);
    const originals=JSON.parse(await readFile(path.join(originalSite,'legacy-redirects.json'),'utf8'));
    assert.deepEqual(redirects,Object.fromEntries(Object.entries(originals).map(([f,t])=>['/'+f+'/',basePath+t.slice('/lume-js'.length)])));
    for(const href of Object.values(redirects)){
        const target=new URL(href,origin),fragment=decodeURIComponent(target.hash.slice(1));target.hash='';
        assert.ok(targets.has(target.href));assert.ok(!fragment||targets.get(target.href).has(fragment));
    }
    const content=async route=>text(article(await load(out,route))).replace(/\s+/g,' ');
    assert.match(await content('/docs/guides/installation/'),/lume-js@2\.8\.0\/dist\/index\.min\.mjs/);
    assert.match(await content('/docs/2.7/guides/installation/'),/lume-js@2\.7\.0\/dist\/index\.min\.mjs/);
    assert.match(await content('/docs/guides/installation/'),/Use only minified files or only readable ones/);
    assert.match(await content('/docs/api/addons/bindLive/'),/Since 2\.8\.0 it also detaches the listeners/);
    assert.match(await content('/docs/api/handlers/on/'),/In 2\.7\.0 and earlier, bindLive\(\) leaves the listener/);
    assert.doesNotMatch(await content('/docs/2.7/api/addons/bindLive/'),/Since 2\.8\.0/);
    for(const route of ['/docs/tutorials/build-todo-app/','/docs/tutorials/build-tic-tac-toe/'])
        assert.match(await content(route),/https:\/\/cdn\.jsdelivr\.net\/npm\/lume-js@2\/dist\/index\.min\.mjs/);
    const current=notes.releases.find(r=>r.version==='2.8.0');
    assert.ok(current);assert.ok(targets.get(origin+basePath+current.route).has(current.id));
    assert.match(await content('/changelog/'),/Stopping bindLive\(\) removes on\(\) listeners/);
    for(const row of catalogue.rows)assert.ok(targets.has(origin+basePath+row.docs));
    for(const release of notes.releases)assert.ok(targets.get(origin+basePath+release.route).has(release.id));
    for(const route of ['/versions/','/changelog/','/changelog/older/']){
        const nodes=descendants(await load(out,route));
        assert.ok(!nodes.some(n=>attr(n,'aria-label')==='Documentation versions'));
    }
    console.log('PASS released corpus',base,sourceCount,'source pages',manifest.length,'rendered pages',codeCount,'code blocks',headingCount,'upstream heading IDs',selectorCount,'version links',hrefs.size,'local URLs',originalLinkCount,'upstream article links',Object.keys(redirects).length,'redirects',unavailableCount,'historical unavailable',notes.releases.length,'release notes');
 }
}finally{await rm(temp,{recursive:true,force:true});}
