// Verify actual pinned translated Rust Book pages using two installed CLIs.
import assert from 'node:assert/strict';
import {execFileSync,spawn,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,readFile,writeFile,readdir,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import path from 'node:path';
import os from 'node:os';
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import {visit} from 'unist-util-visit';

const baseline=process.env.LUME_BASELINE_CLI,current=process.env.LUME_INSTALLED_CLI;
const messageStudy=process.env.LUME_MESSAGES_ADOPTION==='1';
const searchLabelPatch=process.env.LUME_SEARCH_LABEL_PATCH==='1';
assert.ok(baseline&&current,'Set both installed CLI paths');
const sources=[
    {lang:'fr',dir:'ltr',label:'Français',repo:'jimskapt/rust-book-fr',ref:'42bfcc8ccea02a1272e5fda936dd593b88361b80',prefix:'FRENCH/src/',
        licenses:['16fe87b06e802f094b3fbb0894b137bca2b16ef1','25597d5838fa4cd7ff5c3c2bb1d1b4c3731eda7f'],
        pages:['eb663f8a994ac10d3e01e6236d63d48e686061dc','2cf3157b08b8268e462b158a0e4bdd7f4be4d8c4']},
    {lang:'ar',dir:'rtl',label:'العربية',repo:'Khaled-Ghallab/book-rust-ar',ref:'f01222ab7c286f478053bd39b762f3c8603e85f3',prefix:'src/',
        licenses:['38634daab005dcffd47d8a68bd958c809fe2b59a','25597d5838fa4cd7ff5c3c2bb1d1b4c3731eda7f'],
        pages:['219bcefab3ba95fb6f5ea5d9dec73ef5409a8445','4794305866818e6d6bc19db89eaff92c9a41f36f']}
];
if(messageStudy)sources[0]={lang:'ja',dir:'ltr',label:'日本語',repo:'rust-lang-ja/book-ja',ref:'5092e5395bf32a65b277c3b1cc1a81ba288c7d46',prefix:'src/',
    licenses:['3a391344f2f79d997ee0b02a1d671bc5b2bb5064','26d5dccd989dab1bd0931a298678573bf7ec7643'],
    pages:['686cbfdb552d5ee143d06952e53adcb5905ca773','d925594f21f63005c6b44373e465fad401d8c936']};
// Illustrative UI strings, not claimed native-speaker reviewed translations.
const dictionaries={ja:{skip:'本文へ移動',search:'検索',documentation:'ドキュメント',siteLinks:'言語',searchHeading:'{title}を検索',searchCount:'{count} 件',searchClear:'クリア',pageNotFound:'ページが見つかりません'},
    ar:{skip:'انتقل إلى المحتوى',search:'بحث',documentation:'التوثيق',siteLinks:'اللغات',searchHeading:'البحث في {title}',searchCount:'{count} نتائج',searchClear:'مسح',pageNotFound:'الصفحة غير موجودة'}};
const filenames=['ch01-02-hello-world.md','ch01-03-hello-cargo.md'];
const parser=unified().use(remarkParse).use(remarkGfm);
const sourceUrl=(s,file)=>`https://github.com/${s.repo}/blob/${s.ref}/${file}`;
async function pinned(s,file,sha){
    const bytes=process.env.LUME_LANG_ROOT?await readFile(path.join(process.env.LUME_LANG_ROOT,s.lang,path.basename(file))):execFileSync('curl',['-fsSL','--max-time','60',`https://raw.githubusercontent.com/${s.repo}/${s.ref}/${file}`],{maxBuffer:2*1024*1024});
    assert.equal(createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'),sha,file);
    return bytes.toString('utf8');
}
function run(cli,root,...args){
    const r=spawnSync(process.execPath,[cli,...args],{cwd:root,encoding:'utf8',timeout:30000});
    assert.ifError(r.error);assert.equal(r.status,0,r.stderr);return r.stdout.trim();
}
async function snapshot(dir,prefix=''){
    const result={};
    for(const f of await readdir(dir,{withFileTypes:true})){
        if(f.isDirectory())Object.assign(result,await snapshot(path.join(dir,f.name),prefix+f.name+'/'));
        else result[prefix+f.name]=await readFile(path.join(dir,f.name),'utf8');
    }
    return result;
}
const parseCode=tree=>{const code=[];visit(tree,'code',n=>{code.push([n.lang,n.meta,n.value]);});return code;};
function adapt(s,input,file){
    const tree=parser.parse(input),edits=[],code=parseCode(tree),stats={links:0,rawMarkup:0,code:code.length};
    visit(tree,'html',n=>{if(!/^\s*<!--/.test(n.value))stats.rawMarkup++;});
    visit(tree,['link','definition'],n=>{
        if(!n.url||n.url.startsWith('#')||/^[a-z][a-z\d+.-]*:/i.test(n.url))return;
        const target=new URL(n.url,'https://source.invalid/');assert.equal(target.origin,'https://source.invalid');
        const name=decodeURIComponent(target.pathname.slice(1));assert.match(name,/^[a-z0-9-]+\.html$/);
        const from=n.position.start.offset,to=n.position.end.offset,at=input.slice(from,to).lastIndexOf(n.url);assert.ok(at>=0);
        // Out-of-scope mdBook routes become pinned source-file links; its
        // original .html fragment is deliberately not claimed on GitHub.
        edits.push([from+at,from+at+n.url.length,sourceUrl(s,s.prefix+name.replace(/\.html$/,'.md'))]);stats.links++;
    });
    let text=input;
    for(const [start,end,value] of edits.sort((a,b)=>b[0]-a[0]))text=text.slice(0,start)+value+text.slice(end);
    text+='\n\n---\n\n[Source '+s.label+']('+sourceUrl(s,s.prefix+file)+') · [MIT]('+sourceUrl(s,'LICENSE-MIT')+') · [Apache-2.0]('+sourceUrl(s,'LICENSE-APACHE')+')\n';
    assert.deepEqual(parseCode(parser.parse(text)),code);
    const title=tree.children.find(n=>n.type==='heading')?.children.map(n=>n.value??'').join('');
    assert.ok(title);
    return {text:'---\ntitle: '+JSON.stringify(title)+'\n---\n\n'+text,stats};
}
async function freePort(){const server=createServer();await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r);});const port=server.address().port;await new Promise(r=>server.close(r));return port;}
async function http(root,base,output,files){
    const port=await freePort(),child=spawn(process.execPath,[current,'preview',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
    try{
        await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Preview timeout')),10000);child.stdout.once('data',()=>{clearTimeout(timer);resolve();});child.once('exit',()=>{clearTimeout(timer);reject(Error('Preview exited'));});});
        const origin=`http://127.0.0.1:${port}${base}`;
        for(const file of files){
            const url=origin+file.replace(/index\.html$/,'');const get=await fetch(url);assert.equal(get.status,200);assert.equal(await get.text(),output[file]);
            const head=await fetch(url,{method:'HEAD'});assert.equal(head.status,200);assert.match(head.headers.get('content-type'),/text\/html/);
        }
        const missing=await fetch(origin+'missing/');assert.equal(missing.status,404);
        if(messageStudy)assert.equal(await missing.text(),output['404.html']);
    }finally{child.kill();}
}
const project=await mkdtemp(path.join(os.tmpdir(),'lume-language-adoption-'));
try{
    const evidence=[];
    for(const spec of sources){
        await mkdir(path.join(project,spec.lang));
        for(const [i,name] of ['LICENSE-APACHE','LICENSE-MIT'].entries())await pinned(spec,name,spec.licenses[i]);
        for(const [i,file] of filenames.entries()){
            const {text,stats}=adapt(spec,await pinned(spec,spec.prefix+file,spec.pages[i]),file);
            await writeFile(path.join(project,spec.lang,i?'cargo.md':'index.md'),text);
            evidence.push({lang:spec.lang,file,...stats});
        }
    }
    const collections=sources.map(s=>({label:s.label,source:s.lang,entry:'/'+s.lang+'/',versioned:false}));
    for(const base of ['/','/project/']){
        const config={base,entry:'/'+sources[0].lang+'/',title:'Rust',frontmatter:true,search:'body',collections};
        const configure=opts=>writeFile(path.join(project,'lume.config.mjs'),'export default '+JSON.stringify(opts));
        await configure(config);run(baseline,project,'check');run(baseline,project,'build');const before=await snapshot(path.join(project,'dist-docs'));
        run(current,project,'check');run(current,project,'build');assert.deepEqual(await snapshot(path.join(project,'dist-docs')),before);
        const localized={...config,collections:collections.map((c,i)=>({...c,lang:sources[i].lang,dir:sources[i].dir}))};
        await configure(localized);
        const previousLocale=searchLabelPatch?(run(baseline,project,'build'),await snapshot(path.join(project,'dist-docs'))):undefined;
        run(current,project,'check');run(current,project,'build');const after=await snapshot(path.join(project,'dist-docs'));
        if(searchLabelPatch){
            assert.deepEqual(Object.keys(after).sort(),Object.keys(previousLocale).sort());
            for(const [name,html] of Object.entries(after)){
                const matched=sources.find(spec=>name===spec.lang+'/_search/index.html');
                const withoutLabel=matched?html.replace(new RegExp(`(<h1>Search )<span lang="${matched.lang}" dir="${matched.dir}">([^<]*)</span>(</h1>)`),'$1$2$3').replace('id="search-query" dir="auto"','id="search-query"'):html;
                assert.equal(withoutLabel,previousLocale[name],name);
                if(matched){assert.notEqual(html,previousLocale[name]);assert.ok(html.includes(`<h1>Search <span lang="${matched.lang}" dir="${matched.dir}">`));}
            }
        }
        if(messageStudy){
            // Same real content, JSON file read in the trusted JavaScript config
            // and a plain JS dictionary exported from a separate module.
            await writeFile(path.join(project,'ja.json'),JSON.stringify(dictionaries.ja));
            await writeFile(path.join(project,'ar.mjs'),'export default '+JSON.stringify(dictionaries.ar));
            const configFile=`import {readFile} from 'node:fs/promises';\nimport ar from './ar.mjs';\nconst ja=JSON.parse(await readFile(new URL('./ja.json',import.meta.url),'utf8'));\nconst config=${JSON.stringify({...localized,theme:{links:sources.map(s=>({text:s.label,href:'/'+s.lang+'/',lang:s.lang,dir:s.dir}))}})};\nexport default {...config,collections:config.collections.map(c=>({...c,messages:c.lang==='ja'?ja:ar}))};`;
            await writeFile(path.join(project,'lume.config.mjs'),configFile);
            const previousMessages=searchLabelPatch?(run(baseline,project,'build'),await snapshot(path.join(project,'dist-docs'))):undefined;
            run(current,project,'check');run(current,project,'build');
            const translated=await snapshot(path.join(project,'dist-docs')),files=[];let headings=0,code=0;
            if(searchLabelPatch)assert.deepEqual(translated,previousMessages);
            for(const spec of sources){
                for(const file of ['index.html','cargo/index.html']){
                    const name=spec.lang+'/'+file,html=translated[name];files.push(name);
                    const article=h=>h.match(/<article[\s\S]*?<\/article>/)[0];
                    assert.equal(article(html),article(after[name]));
                    assert.ok(html.includes(`<html lang="${spec.lang}" dir="${spec.dir}">`));
                    assert.ok(html.includes('>'+dictionaries[spec.lang].skip+'</a>'));
                    assert.ok(html.includes('>'+dictionaries[spec.lang].search+'</a>'));
                    assert.ok(html.includes('aria-label="'+dictionaries[spec.lang].documentation+'"'));
                    assert.match(html,/<span hidden id="lume-label-outline" lang="en" dir="ltr">On this page<\/span>/);
                    assert.ok(html.includes('lang="'+spec.lang+'" hreflang="'+spec.lang+'" dir="'+spec.dir+'"'));
                    assert.doesNotMatch(html,/<script|<iframe/);
                    headings+=(article(html).match(/<h[1-6](?: |\>)/g)??[]).length;
                    code+=(article(html).match(/<pre\b/g)??[]).length;
                }
                const name=spec.lang+'/_search/index.html',search=translated[name];files.push(name);
                assert.ok(search.includes(`<html lang="${spec.lang}" dir="${spec.dir}">`));
                assert.ok(search.includes('data-count="'+dictionaries[spec.lang].searchCount+'"'));
                assert.match(search,/data-empty-lang="en" data-empty-dir="ltr"/);
                assert.match(search,/search-body-localized\.js/);
                const result=h=>h.match(/<ul id="search-results"[\s\S]*?<\/ul>/)[0];
                assert.equal(result(search),result(after[name]));
            }
            assert.equal(translated['manifest.json'],after['manifest.json']);
            assert.equal(translated['_lume/site.css'],after['_lume/site.css']);
            assert.ok(translated['404.html'].includes(dictionaries[sources[0].lang].pageNotFound));
            assert.equal(code,evidence.reduce((a,e)=>a+e.code,0));
            await http(project,base,translated,files);
            console.log(JSON.stringify({base,searchLabelPatch,messages:true,disabledFiles:Object.keys(before).length,pages:4,searchPages:2,headings,code,GET_HEAD:files.length,evidence}));
            continue;
        }
        const files=[];let headings=0,code=0;
        for(const s of sources){
            for(const file of ['index.html','cargo/index.html']){
                const name=s.lang+'/'+file,html=after[name];files.push(name);
                assert.ok(html.includes(`<html lang="${s.lang}" dir="${s.dir}">`));
                const article=h=>h.match(/<article[\s\S]*?<\/article>/)[0];
                const normalized=article(html).replace(/(<pre[^>]*?) dir="ltr"/g,'$1');
                assert.equal(normalized,article(before[name]));
                assert.doesNotMatch(article(html),/<script|<iframe/);
                headings+=(normalized.match(/<h[1-6](?: |\>)/g)??[]).length;
                code+=(normalized.match(/<pre\b/g)??[]).length;
                if(s.dir==='rtl')assert.equal((article(html).match(/<pre[^>]+ dir="ltr"/g)??[]).length,(normalized.match(/<pre\b/g)??[]).length);
                const oldRemaining=before[name].replace(/<article[\s\S]*?<\/article>/,'');
                const newRemaining=html.replace(/<article[\s\S]*?<\/article>/,'').replace(/aria-labelledby="([^"]+)"([^>]*?)><span hidden id="\1" lang="en" dir="ltr">([^<]*)<\/span>/g,'aria-label="$3"$2>').replace(/ lang="en"(?: dir="ltr")?(?= href=|>)/g,'').replace(`lang="${s.lang}" dir="${s.dir}"`,'lang="en"');
                assert.equal(newRemaining,oldRemaining);
            }
            const name=s.lang+'/_search/index.html';files.push(name);let count=0;
            const normalized=after[name].replace(new RegExp(`<li lang="${s.lang}" dir="${s.dir}"`,'g'),()=>{count++;return '<li';})
                .replace(new RegExp(`(<h1>Search )<span lang="${s.lang}" dir="${s.dir}">([^<]*)</span>(</h1>)`),'$1$2$3').replace('id="search-query" dir="auto"','id="search-query"');
            assert.ok(count>1);assert.equal(normalized,before[name]);
        }
        for(const key of Object.keys(before))if(!files.includes(key))assert.equal(after[key],before[key],key);
        assert.equal(code,evidence.reduce((a,e)=>a+e.code,0));
        await http(project,base,after,files);
        console.log(JSON.stringify({base,searchLabelPatch,disabledFiles:Object.keys(before).length,pages:4,searchPages:2,headings,code,GET_HEAD:files.length,evidence}));
    }
}finally{await rm(project,{recursive:true,force:true});}
