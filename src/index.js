import { readFile, readdir, lstat, realpath, mkdir, writeFile, copyFile, mkdtemp, rm, chmod, rmdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeSlug from 'rehype-slug';
import rehypeSanitize from 'rehype-sanitize';
import rehypeStringify from 'rehype-stringify';
import { visit } from 'unist-util-visit';
import { renderDocument } from '../vendor/ssr/src/core/render.js';
import { escapeHtml } from '../vendor/ssr/src/core/utils.js';
import { marker, markerText, ownedOutput, replaceOutput } from './output.js';
import { normalizeGithubSource, sourceUrl, githubPath } from './github-source.js';

const parser = unified().use(remarkParse).use(remarkGfm).use(remarkRehype).use(rehypeSlug).use(rehypeSanitize);
const stringify = unified().use(rehypeStringify);
const compare = (a,b) => a < b ? -1 : a > b ? 1 : 0;
const safeSegment = s => /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(s) && !s.endsWith('.');
const contains = (a,b) => {const rel = path.relative(a,b);return rel === '' || (!rel.startsWith('..'+path.sep) && rel !== '..' && !path.isAbsolute(rel));};
const exists = async p => {try{return await lstat(p);}catch(e){if(e.code==='ENOENT')return null;throw e;}};
const imageTypes = /\.(png|jpe?g|gif|webp|avif|ico)$/i;

export const defineConfig = config => config;

async function safePath(root, name) {
    if (typeof name !== 'string' || path.isAbsolute(name) || name.includes('\\') || !name.split('/').every(safeSegment)) throw new Error('Invalid project path: '+name);
    let current = root;
    for (const part of name.split('/')) {
        current = path.join(current,part);
        const info = await exists(current);
        if (info?.isSymbolicLink()) throw new Error('Symlink is not allowed: '+name);
    }
    return current;
}

export async function normalizeConfig(config={}, cwd=process.cwd()) {
    const root = await realpath(cwd);
    const source = await safePath(root,config.source ?? 'docs');
    const outDir = await safePath(root,config.outDir ?? 'dist-docs');
    if (contains(source,outDir)||contains(outDir,source)||outDir===root||source===root) throw new Error('Source and output must be separate project directories');
    // Output must be a direct child: do not create or remove arbitrary paths.
    if(path.dirname(outDir)!==root) throw new Error('Output directory must be a direct child of the project');
    const base = config.base ?? '/';
    if (typeof base!=='string'||!/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(base)) throw new Error('Base must be / or /project/');
    const title = config.title ?? 'Documentation';
    if(typeof title!=='string'||!title.trim()) throw new Error('Title must be nonempty text');
    let siteUrl;
    if(config.siteUrl!==undefined) {
        if(typeof config.siteUrl!=='string'||!/^https?:\/\/[^/?#]/i.test(config.siteUrl))throw new Error('siteUrl must be an absolute HTTP(S) URL');
        const u=new URL(config.siteUrl);
        if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.search||u.hash||u.pathname!==base)throw new Error('siteUrl must be an HTTP(S) URL ending at base');
        siteUrl=u.href;
    }
    return {root,source,outDir,base,title,siteUrl,githubSource:normalizeGithubSource(config.githubSource)};
}
async function inventory(root, dir=root) {
    const found=[];
    for(const ent of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>compare(a.name,b.name))) {
        if(ent.name.startsWith('.'))continue;
        if(!safeSegment(ent.name))throw new Error('Unsupported filename: '+ent.name);
        const f=path.join(dir,ent.name);
        if(ent.isSymbolicLink())throw new Error('Symlink is not allowed: '+f);
        if(ent.isDirectory())found.push(...await inventory(root,f));
        else if(ent.isFile())found.push(path.relative(root,f).split(path.sep).join('/'));
    }
    return found;
}
const textOf = n => n.type==='text'?n.value:(n.children??[]).map(textOf).join('');
const routeOf = f => {
    const noExt=f.slice(0,-3);
    const root=noExt.replace(/(^|\/)(?:index|README)$/i,'');
    return '/'+(root?root+'/':'');
};
const href = (base,route) => base.slice(0,-1)+route;
function layout(c,page,pages) {
    const esc = escapeHtml;
    const current = pages.indexOf(page);
    const link = (p,label) => `<a href="${esc(href(c.base,p.route))}">${esc(label ?? p.title)}</a>`;
    const navigation = pages.map(p => `<li><a href="${esc(href(c.base,p.route))}"${p===page?' aria-current="page"':''}>${esc(p.title)}</a></li>`).join('');
    const toc = page.headings.map(v => `<li><a href="#${esc(encodeURIComponent(v.id))}">${esc(v.text)}</a></li>`).join('');
    // The article fragment is the only unsescaped value: it came from
    // the sanitized Markdown AST, not directly from source text.
    const html = stringify.stringify(page.tree);
    return renderDocument({
        head: `<title>${esc(page.title+' | '+c.title)}</title><link rel="stylesheet" href="${esc(href(c.base,'/_lume/site.css'))}" />${c.siteUrl?`<link rel="canonical" href="${esc(new URL(page.route.slice(1),c.siteUrl).href)}" />`:''}`,
        body: `<a class="skip" href="#content">Skip to content</a><header><a href="${esc(c.base)}">${esc(c.title)}</a></header><div class="layout"><nav aria-label="Documentation"><ul>${navigation}</ul></nav><main id="content"><article><h1>${esc(page.title)}</h1>${html}</article>${c.githubSource?`<p class="source-link"><a href="${esc(sourceUrl(c.githubSource,page.file))}">View source on GitHub</a></p>`: ''}<nav aria-label="Page navigation" class="pager">${current>0?link(pages[current-1],'← '+pages[current-1].title):''}${current<pages.length-1?link(pages[current+1],pages[current+1].title+' →'):''}</nav></main><aside><nav aria-label="On this page"><strong>On this page</strong><ul>${toc}</ul></nav></aside></div>`
    });
}
async function prepare(config,cwd) {
    const c=await normalizeConfig(config,cwd);
    const files=await inventory(c.source);
    const pages=[],assets=new Map(),names=new Set(),sourceMap=new Map(),routes=new Map();
    const reserve=f=>{const key=f.toLowerCase();if([...names].some(n=>n===key||n.startsWith(key+'/')||key.startsWith(n+'/')))throw new Error('Output collision: '+f);names.add(key);};
    reserve('_lume/site.css'); reserve(marker); reserve('.nojekyll');reserve('404.html');reserve('manifest.json');
    for(const file of files) {
        if(file.toLowerCase().endsWith('.md')) {
            const route=routeOf(file);reserve(route.slice(1)+'index.html');
            const tree=await parser.run(parser.parse(await readFile(path.join(c.source,file),'utf8')));
            let title=file.split('/').pop().replace(/\.md$/i,''); let first=true;
            const headings=[], ids=new Set();
            visit(tree,'element',(node,index,parent)=>{
                // Scrollable code blocks and tables must be reachable by keyboard.
                if(node.tagName==='pre'||node.tagName==='table')node.properties.tabIndex=0;
                const id=node.properties.id;
                if(typeof id==='string'){if(ids.has(id))throw new Error('Duplicate ID in '+file);ids.add(id);}
                if(/^h[1-6]$/.test(node.tagName)){
                    if(node.tagName==='h1'&&first){title=textOf(node)||title;node.tagName='div';node.properties.className=['page-anchor'];node.children=[];first=false;}
                    else{if(node.tagName==='h1')node.tagName='h2';headings.push({id,text:textOf(node)});}
                }
            });
            const page={file,route,title,tree,ids,headings};
            pages.push(page);sourceMap.set('/'+file,page);routes.set(route,page);
        } else if(imageTypes.test(file)||/\.(pdf|txt)$/i.test(file)) {reserve(file);assets.set('/'+file,'/'+file);}
        else throw new Error('Unsupported content file: '+file);
    }
    if(!routes.has('/'))throw new Error('Add index.md or README.md at the source root');
    pages.sort((a,b)=>a.route==='/'?-1:b.route==='/'?1:compare(a.route,b.route));
    const origin='https://docs.invalid';
    for(const page of pages)visit(page.tree,'element',node=>{
        const image=node.tagName==='img';if(!image&&node.tagName!=='a')return;
        const prop=image?'src':'href', value=node.properties[prop];
        const fail=()=>{throw new Error('Broken or unsafe URL in '+page.file+': '+String(value));};
        if(typeof value!=='string'||!value||/[\\\u0000-\u0020]/.test(value)||value.startsWith('//'))fail();
        let pathname,fragment;
        if(/^[a-z][a-z\d+.-]*:/i.test(value)){
            if(image)fail();
            let u;try{u=new URL(value);}catch{fail();}
            if(!((/^https?:\/\/[^/?#]/i.test(value)&&['https:','http:'].includes(u.protocol)&&u.hostname)||u.protocol==='mailto:'))fail();
            try{pathname=githubPath(c.githubSource,u);if(pathname)fragment=decodeURIComponent(u.hash.slice(1));}catch{fail();}
            if(!pathname){node.properties[prop]=u.href;return;}
        } else {
            let u;try{u=new URL(value,origin+'/'+page.file);}catch{fail();}
            if(u.origin!==origin||u.search||/%2f|%5c/i.test(u.pathname))fail();
            // A path outside the corpus is not a local navigation target.
            try{pathname=decodeURIComponent(u.pathname);fragment=decodeURIComponent(u.hash.slice(1));}catch{fail();}
        }
        const dest=sourceMap.get(pathname)||routes.get(pathname);
        if(image){if(!assets.has(pathname)||!imageTypes.test(pathname)||fragment)fail();node.properties[prop]=href(c.base,pathname);return;}
        if(dest){const id=fragment?'user-content-'+fragment:'';if(id&&!dest.ids.has(id))fail();node.properties[prop]=href(c.base,dest.route)+(id?'#'+encodeURIComponent(id):'');return;}
        if(assets.has(pathname)&&!fragment){node.properties[prop]=href(c.base,pathname);return;}
        if(c.githubSource?.externalFiles.has(pathname.slice(1))){node.properties[prop]=sourceUrl(c.githubSource,pathname.slice(1),fragment);return;}
        fail();
    });
    return {c,pages,assets};
}
export async function check(config={},cwd=process.cwd()) {
    const {pages,assets}=await prepare(config,cwd);
    return {pages:pages.length,assets:assets.size};
}
export async function build(config={},cwd=process.cwd()) {
    const c = await normalizeConfig(config,cwd);
    const lock = path.join(c.root,'.lume-build-lock');
    try { await mkdir(lock); }
    catch(e) {
        if(e.code==='EEXIST') throw new Error('Another build is running; if interrupted, check that no build is running before removing '+lock);
        throw e;
    }
    let stage;
    try {
        const old = await ownedOutput(c.outDir);
        const {pages,assets} = await prepare(config,cwd);
        stage = await mkdtemp(path.join(c.root,'.lume-stage-'));
        const write = async(f,data) => {
            const dest = path.join(stage,f);
            await mkdir(path.dirname(dest),{recursive:true});
            await writeFile(dest,data);
        };
        for(const page of pages)await write(page.route.slice(1)+'index.html',await layout(c,page,pages));
        for(const [f] of assets){const dest=path.join(stage,f.slice(1));await mkdir(path.dirname(dest),{recursive:true});await copyFile(path.join(c.source,f.slice(1)),dest);}
        await write('_lume/site.css',await readFile(fileURLToPath(new URL('./theme.css',import.meta.url))));
        await write('manifest.json',JSON.stringify(pages.map(({route,title,headings})=>({route,title,headings})),null,2)+'\n');
        await write('.nojekyll','');await write(marker,markerText);
        await write('404.html',await renderDocument({head:'<title>Page not found</title>',body:`<main><h1>Page not found</h1><a href="${escapeHtml(c.base)}">Back to documentation</a></main>`}));
        // Staging remains private until the static site is complete.
        await chmod(stage,0o755);
        await replaceOutput(c.root,c.outDir,stage,old);
        stage=undefined;
        return {pages:pages.length,assets:assets.size,outDir:c.outDir};
    } finally {
        try { if(stage) await rm(stage,{recursive:true,force:true}); }
        finally { await rmdir(lock); }
    }
}
