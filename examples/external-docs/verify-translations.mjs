// Pinned multilingual excerpts, real installed CLI, optional real browser.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync,spawn} from 'node:child_process';
import {mkdtemp,mkdir,readFile,writeFile,readdir,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createServer} from 'node:net';
import {pathToFileURL} from 'node:url';

const [oldCli,newCli]=process.argv.slice(2);
assert.ok(oldCli&&newCli,'Pass the installed baseline and candidate CLI paths');
const root=await mkdtemp(path.join(os.tmpdir(),'lume-translations-adopter-'));
const sources=[
    {lang:'en',repo:'rust-lang/book',ref:'0dc9b6b273e51160f839868c1b8287a4e4221cec',sha:'a70b2db6d39201822c1e77379dca127d19e446d2',heading:'Project Directory Setup',label:'English',dir:'ltr',route:'directory-setup'},
    {lang:'ar',repo:'Khaled-Ghallab/book-rust-ar',ref:'f01222ab7c286f478053bd39b762f3c8603e85f3',sha:'219bcefab3ba95fb6f5ea5d9dec73ef5409a8445',heading:'إعداد مجلد المشروع',label:'العربية',dir:'rtl',route:'dalil'}
];
async function pinned(s,file,sha){
    const bytes=process.env.LUME_TRANSLATIONS_SOURCE?await readFile(path.join(process.env.LUME_TRANSLATIONS_SOURCE,s.lang,path.basename(file))):execFileSync('curl',['-fsSL','--max-time','60',`https://raw.githubusercontent.com/${s.repo}/${s.ref}/${file}`],{maxBuffer:2*1024*1024});
    assert.equal(createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'),sha,file);
    return bytes.toString('utf8');
}
const collections=[],translations=[];
for(const version of ['current','previous']){
    const group=[];
    for(const s of sources){
        const file='src/ch01-02-hello-world.md',chapter=await pinned(s,file,s.sha);
        await pinned(s,'LICENSE-MIT','25597d5838fa4cd7ff5c3c2bb1d1b4c3731eda7f');
        await pinned(s,'LICENSE-APACHE','38634daab005dcffd47d8a68bd958c809fe2b59a');
        const start=chapter.indexOf('### '+s.heading+'\n'),end=chapter.indexOf('<!-- Old headings.',start);
        assert.ok(start>=0&&end>start);const excerpt=chapter.slice(start,end).trim().replace(/^### /,'# ');
        assert.equal((excerpt.match(/^```[a-z]+/gm)??[]).length,2);
        const source=s.lang+'-'+version,entry='/'+source+'/',route=entry+s.route+'/',label=s.label+' '+(version==='current'?'2':'1');
        await mkdir(path.join(root,source));
        const link=file=>`https://github.com/${s.repo}/blob/${s.ref}/${file}`;
        await writeFile(path.join(root,source,'index.md'),'# '+label+'\n\n[Topic](setup.md)\n');
        await writeFile(path.join(root,source,'setup.md'),excerpt+`\n\n[Source](${link(file)}) · [MIT](${link('LICENSE-MIT')}) · [Apache-2.0](${link('LICENSE-APACHE')})\n`);
        const pages=[{file:'index.md'},{file:'setup.md',route}];
        if(s.lang==='en'&&version==='current'){await writeFile(path.join(root,source,'untranslated.md'),'# Untranslated example\n\nOnly English.\n');pages.push({file:'untranslated.md'});}
        collections.push({source,entry,label,lang:s.lang,dir:s.dir,versioned:true,navigation:[{title:label,pages}],...(s.lang==='ar'?{messages:{documentation:'التوثيق'}}:{})});
        group.push(route);
    }
    translations.push(group);
}
const config={title:'Rust',entry:'/en-current/',search:true,collections};
const cfg=(base,enabled)=>writeFile(path.join(root,'lume.config.mjs'),'export default '+JSON.stringify({...config,base,...(enabled?{translations,collections:collections.map(c=>c.lang==='ar'?{...c,messages:{...c.messages,languages:'اللغات'}}:c)}:{})})+';');
const run=(cli,...args)=>execFileSync(process.execPath,[path.resolve(cli),...args],{cwd:root,encoding:'utf8',timeout:30000});
const output=path.join(root,'dist-docs');
async function manifest(dir=output,relative=''){
    const result={};
    for(const e of await readdir(dir,{withFileTypes:true})){
        const key=relative+e.name,absolute=path.join(dir,e.name);
        if(e.isDirectory())Object.assign(result,await manifest(absolute,key+'/'));
        else result[key]=createHash('sha256').update(await readFile(absolute)).digest('hex');
    }
    return result;
}
const html=route=>readFile(path.join(output,route,'index.html'),'utf8');
const langs=s=>s.match(/<nav class="header-links languages".*?<\/nav>/)?.[0];
const versions=s=>s.match(/<nav [^>]* class="versions".*?<\/nav>/)?.[0];
async function freePort(){const server=createServer();await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r);});const port=server.address().port;await new Promise(r=>server.close(r));return port;}
let browser;
try{
    if(process.env.LUME_PLAYWRIGHT&&process.env.LUME_CHROMIUM){
        const {chromium}=await import(pathToFileURL(process.env.LUME_PLAYWRIGHT));browser=await chromium.launch({executablePath:process.env.LUME_CHROMIUM,headless:true});
    }
    for(const base of ['/','/project/']){
        await cfg(base,false);run(oldCli,'check');run(oldCli,'build');
        const baseline=await manifest(),before=await html('/en-current/directory-setup/');
        assert.match(versions(before),/\/ar-current\/dalil\//);assert.equal(langs(before),undefined);
        run(newCli,'check');run(newCli,'build');assert.deepEqual(await manifest(),baseline);
        await cfg(base,true);run(newCli,'check');run(newCli,'build');
        const candidate=await manifest();
        assert.deepEqual(Object.keys(candidate).sort(),Object.keys(baseline).sort());
        assert.equal(candidate['_lume/site.css'],baseline['_lume/site.css']);
        const en=await html('/en-current/directory-setup/'),ar=await html('/ar-current/dalil/'),previous=await html('/en-previous/directory-setup/');
        assert.ok(langs(en).includes(`href="${base}ar-current/dalil/" lang="ar" hreflang="ar" dir="rtl"`));
        assert.ok(langs(ar).includes('aria-label="اللغات"'));
        assert.ok(langs(ar).includes('dir="rtl" aria-current="page"'));
        assert.ok(langs(previous).includes(`href="${base}ar-previous/dalil/"`));
        assert.doesNotMatch(versions(en),/\/ar-current\/|\/ar-previous\//);
        assert.match(versions(en),/\/en-previous\/directory-setup\//);
        assert.equal(langs(await html('/en-current/untranslated/')),undefined);
        assert.equal(langs(await html('/en-current/_search/')),undefined);
        assert.doesNotMatch(en,/<script/);
        const changed=Object.keys(candidate).filter(k=>candidate[k]!==baseline[k]);
        assert.equal(changed.length,9);assert.ok(changed.every(k=>k.endsWith('index.html')));
        const port=await freePort(),child=spawn(process.execPath,[path.resolve(newCli),'preview',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
        try{
            await new Promise((r,j)=>{const timer=setTimeout(()=>j(Error('Preview timeout')),10000);child.stdout.once('data',()=>{clearTimeout(timer);r();});child.once('exit',()=>{clearTimeout(timer);j(Error('Preview exited'));});});
            const origin=`http://127.0.0.1:${port}${base}`;
            for(const route of ['en-current/directory-setup/','ar-current/dalil/','en-previous/directory-setup/','ar-previous/dalil/','en-current/untranslated/']){
                const get=await fetch(origin+route),head=await fetch(origin+route,{method:'HEAD'});assert.equal(get.status,200);assert.equal(await get.text(),await html(route));assert.equal(head.status,200);assert.match(head.headers.get('content-type'),/text\/html/);
            }
            assert.equal((await fetch(origin+'ar-current/untranslated/')).status,404);
            let browserChecks=0;
            if(browser)for(const width of [320,1280])for(const theme of ['light','dark']){
                const context=await browser.newContext({viewport:{width,height:760},colorScheme:theme,javaScriptEnabled:false});
                try{
                    const p=await context.newPage();
                    for(const version of ['current','previous']){
                        const start=origin+'en-'+version+'/directory-setup/',target=origin+'ar-'+version+'/dalil/';
                        await p.goto(start);const navigation=p.getByRole('navigation',{name:'Languages'}),link=navigation.getByRole('link',{name:'العربية '+(version==='current'?'2':'1')});
                        // Tab through the native header in order, activate the language link.
                        let focused=false;for(let i=0;i<12;i++){await p.keyboard.press('Tab');if(await link.evaluate(e=>document.activeElement===e)){focused=true;break;}}
                        assert.ok(focused);await p.keyboard.press('Enter');await p.waitForURL(target);
                        assert.equal(await p.locator('html').getAttribute('lang'),'ar');assert.equal(await p.locator('html').getAttribute('dir'),'rtl');
                        const arNav=p.getByRole('navigation',{name:'اللغات'}),back=arNav.getByRole('link',{name:'English '+(version==='current'?'2':'1')});
                        assert.equal(await arNav.locator('[aria-current=page]').count(),1);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));
                        await back.focus();await p.keyboard.press('Enter');await p.waitForURL(start);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));
                        browserChecks++;
                    }
                }finally{await context.close();}
            }
            console.log(JSON.stringify({base,pages:9,files:Object.keys(baseline).length,disabledByteExact:true,changed,gets:5,heads:5,missing404:1,browser:browser?.version(),browserChecks}));
        }finally{child.kill();}
    }
}finally{await browser?.close();await rm(root,{recursive:true,force:true});}
