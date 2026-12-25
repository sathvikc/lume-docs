// Installed baseline/candidate smoke: MDN excerpts and a separate synthetic RTL stress case.
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,readFile,writeFile,rm,readdir} from 'node:fs/promises';
import {createServer} from 'node:net';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';

const [oldCli,newCli]=process.argv.slice(2).map(p=>path.resolve(p));
assert.ok(oldCli&&process.env.LUME_PLAYWRIGHT&&process.env.LUME_CHROMIUM,'Give baseline CLI, optionally candidate CLI, and browser paths');
const {chromium}=await import(pathToFileURL(process.env.LUME_PLAYWRIGHT));
const browser=await chromium.launch({executablePath:process.env.LUME_CHROMIUM,headless:true});
const root=await mkdtemp(path.join(os.tmpdir(),'lume-languages-'));
const locales=[
    ['en-us','en-US','English (US)','b23c1a35866c02a1fa880b082c1d37df6baaf372'],
    ['es','es','Español','7b0efcc7593736b695fd2be236f9c094f3ffe0cc'],
    ['fr','fr','Français','181b8665ecae183549e101071fd51f9dd78393c2'],
    ['ja','ja','日本語','798bbc5f4442630ee1d75cd56a064f43baaabf2f'],
    ['ko','ko','한국어','a7f811b08425f0cf9fa4286fcc71137efa5cbd1f'],
    ['pt-br','pt-BR','Português (do Brasil)','d73295a18fdf2ce61b70f56f395fdadc25de60a8'],
    ['ru','ru','Русский','832693b923ba1a5b9f3bb3c32050d44108d106f9'],
    ['zh-cn','zh-CN','中文 (简体)','345b797eeee1c9402567e4a4793b5677ce17c952']
];
const mdnRef='b7f0930346223bb7a1b2e425e7dfdc8be3a4af5d',translationRef='a1937e85aabe8ded387f46bd8ba74285588eaa30';
async function excerpt([source,lang,label,sha]){
    const rel='files/'+source+'/web/html/reference/global_attributes/lang/index.md',repo=source==='en-us'?'content':'translated-content',ref=source==='en-us'?mdnRef:translationRef;
    const bytes=process.env.LUME_MENU_SOURCE?await readFile(path.join(process.env.LUME_MENU_SOURCE,source+'.md')):execFileSync('curl',['-fsSL','--max-time','60','https://raw.githubusercontent.com/mdn/'+repo+'/'+ref+'/'+rel]);
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),sha);
    const text=bytes.toString('utf8'),title=text.match(/^title: (.*)$/m)?.[1].replace(/^"|"$/g,'');
    assert.ok(title);const body=text.split(/^---\s*$/m)[2].trim().split(/\n\s*\n/).find(p=>!p.startsWith('{{'));
    assert.ok(body);
    const paragraph=body.replace(/\]\(\//g,'](https://developer.mozilla.org/').replace(/\{\{(?:glossary|RFC)\((?:[^"]*?)"([^"]+)"(?:\s*,\s*"([^"]+)")?\)\}\}/gi,(_,a,b)=>b??a);
    return '# '+title+'\n\n'+paragraph+'\n\n['+title+'](https://developer.mozilla.org/'+lang+'/docs/Web/HTML/Reference/Global_attributes/lang) by Mozilla Contributors, [CC BY-SA 2.5](https://creativecommons.org/licenses/by-sa/2.5/). [Pinned original](https://github.com/mdn/'+repo+'/blob/'+ref+'/'+rel+'). Excerpt; links made absolute and macros replaced with literal labels.\n';
}
async function verifyLicense(){
    const file='files/en-us/mdn/writing_guidelines/attrib_copyright_license/index.md';
    const bytes=process.env.LUME_MENU_SOURCE?await readFile(path.join(process.env.LUME_MENU_SOURCE,'mdn-license.md')):execFileSync('curl',['-fsSL','--max-time','60','https://raw.githubusercontent.com/mdn/content/'+mdnRef+'/'+file]);
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),'feb38e62632c417a1f1ac8df89e05cb9cc78437a');
}
async function makeFixture(kind){
    const dir=path.join(root,kind);await mkdir(dir);
    const collections=[],routes=[];
    const entries=kind==='mdn'?locales:[
        ['ar','ar','العربية – دليل الاستخدام والتوثيق الكامل'],['en','en','English – complete developer documentation'],
        ['fr','fr','Français – documentation complète'],['es','es','Español – documentación completa'],
        ['ja','ja','日本語 – 開発者向け完全なドキュメント'],['pt','pt-BR','Português (do Brasil) – documentação completa']
    ];
    for(const info of entries){
        const [source,lang,label]=info,entry='/'+source+'/',route=entry+'topic/';
        await mkdir(path.join(dir,source));
        await writeFile(path.join(dir,source,'index.md'),'# '+label+'\n\n[Topic](topic.md)\n');
        await writeFile(path.join(dir,source,'topic.md'),kind==='mdn'?await excerpt(info):'# '+label+'\n\nSynthetic UI layout test.\n');
        await writeFile(path.join(dir,source,'unmapped.md'),'# Unmapped\n');
        collections.push({source,label,lang,dir:lang==='ar'?'rtl':'ltr',entry,versioned:true,...(lang==='ar'?{messages:{languages:'اللغات'}}:{})});
        routes.push(route);
    }
    const current=collections[0],previous={...current,source:'previous',entry:'/previous/',label:current.label+' 1'};
    await mkdir(path.join(dir,'previous'));for(const f of ['index.md','topic.md','unmapped.md'])await writeFile(path.join(dir,'previous',f),await readFile(path.join(dir,current.source,f)));
    collections.push(previous);
    const theme={links:['Reference','Guides','Examples','Community','About'].map((text,i)=>({text,href:i?current.entry+'unmapped/':current.entry}))};
    return {dir,collections,routes,theme,current};
}
const run=(cli,dir,...args)=>execFileSync(process.execPath,[cli,...args],{cwd:dir,encoding:'utf8',timeout:30000});
async function configure(f,base,count){
    await writeFile(path.join(f.dir,'lume.config.mjs'),'export default '+JSON.stringify({title:'Documentation',entry:f.current.entry,base,collections:f.collections,theme:f.theme,search:true,...(count?{translations:[f.routes.slice(0,count)]}:{})})+';');
}
async function files(dir,relative=''){
    const result={};for(const e of await readdir(dir,{withFileTypes:true})){const n=relative+e.name,p=path.join(dir,e.name);if(e.isDirectory())Object.assign(result,await files(p,n+'/'));else result[n]=createHash('sha256').update(await readFile(p)).digest('hex');}return result;
}
async function freePort(){const server=createServer();await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r);});const port=server.address().port;await new Promise(r=>server.close(r));return port;}
async function withServer(cli,dir,base,fn){
    const port=await freePort(),child=spawn(process.execPath,[cli,'preview',String(port)],{cwd:dir,stdio:['ignore','pipe','pipe']});
    try{await new Promise((r,j)=>{const timer=setTimeout(()=>j(Error('Preview timeout')),10000);child.stdout.once('data',()=>{clearTimeout(timer);r();});child.once('exit',()=>{clearTimeout(timer);j(Error('Preview exited'));});});return await fn('http://127.0.0.1:'+port+base);}
    finally{child.kill();}
}
async function geometry(p){return await p.evaluate(()=>({header:document.querySelector('header').getBoundingClientRect().height,article:document.querySelector('article h1').getBoundingClientRect().top,viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));}
async function audit(f,kind,base,count,cli,stage){
    await configure(f,base,count);run(cli,f.dir,'check');run(cli,f.dir,'build');
    const output=path.join(f.dir,'dist-docs'),manifest=await files(output);
    if(count>0)await withServer(cli,f.dir,base,async origin=>{
        const route=f.routes[0].slice(1),target=f.routes[count-1].slice(1),url=origin+route;
        for(const width of [320,1280])for(const theme of ['light','dark']){
            const context=await browser.newContext({viewport:{width,height:760},colorScheme:theme,javaScriptEnabled:false});
            try{
                const p=await context.newPage();await p.goto(url);
                const nav=p.locator('nav.languages'),details=nav.locator('details'),compact=await details.count()>0;
                const g=await geometry(p),row={kind,stage,base,count,width,theme,compact,...g};
                if(stage==='candidate'&&count>=4){
                    assert.equal(compact,true);assert.ok(g.scroll<=g.viewport+1,'closed reflow');
                    const summary=details.locator('summary'),last=nav.locator('li a').last(),version=p.locator('nav.versions details');
                    assert.equal(await p.getByRole('navigation',{name:kind==='rtl-stress'?'اللغات':'Languages',exact:true}).count(),1);
                    assert.equal(await nav.locator('[aria-current=page]').count(),1);
                    assert.ok((await summary.textContent()).includes(f.current.label));assert.equal(await details.getAttribute('open'),null);assert.equal(await last.isVisible(),false);
                    let reached=false;for(let i=0;i<20;i++){await p.keyboard.press('Tab');if(await summary.evaluate(e=>document.activeElement===e)){reached=true;break;}}assert.ok(reached);
                    assert.ok(await summary.evaluate(e=>e.matches(':focus-visible')&&parseFloat(getComputedStyle(e).outlineWidth)>=3));
                    await p.keyboard.press('Enter');assert.equal(await details.getAttribute('open'),'');
                    const open=await geometry(p);assert.ok(open.scroll<=open.viewport+1,'open language reflow');row.openHeader=open.header;
                    for(const a of await nav.locator('a').all()){assert.ok(await a.isVisible());const b=await a.boundingBox();assert.ok(b.x>=-1&&b.x+b.width<=width+1);}
                    await p.keyboard.press('Escape');row.escapeCloses=await details.getAttribute('open')===null;
                    if(row.escapeCloses)await p.keyboard.press('Space');
                    await p.keyboard.press('Tab');assert.equal(await nav.locator('a').first().evaluate(e=>document.activeElement===e),true);
                    await p.keyboard.press('Shift+Tab');assert.equal(await summary.evaluate(e=>document.activeElement===e),true);await p.keyboard.press('Enter');assert.equal(await details.getAttribute('open'),null);
                    await p.keyboard.press('Space');assert.equal(await details.getAttribute('open'),'');
                    if(await version.count()){
                        const vsummary=version.locator('summary');await vsummary.focus();await p.keyboard.press('Enter');assert.equal(await version.getAttribute('open'),'');assert.equal(await details.getAttribute('open'),null);
                        await summary.focus();await p.keyboard.press('Enter');assert.equal(await details.getAttribute('open'),'');assert.equal(await version.getAttribute('open'),null);row.exclusive=true;
                        // Simulate lack of native named-group exclusivity in this same browser.
                        // Both lists must remain in flow and not cover one another.
                        await p.evaluate(()=>{for(const e of document.querySelectorAll('header details[name=lume-header-navigation]')){e.removeAttribute('name');e.open=true;}});
                        const both=await p.evaluate(()=>{const [a,b]=[...document.querySelectorAll('header .language-compact ul,header .language-coexist ul')].map(e=>e.getBoundingClientRect());return {overlap:Math.min(a.right,b.right)>Math.max(a.left,b.left)&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top),width:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth};});
                        assert.equal(both.overlap,false);assert.ok(both.width<=both.viewport+1);row.bothOpenWithoutName=true;
                        await p.evaluate(()=>{for(const e of document.querySelectorAll('header .language-compact details,header .language-coexist details')){e.open=false;e.setAttribute('name','lume-header-navigation');}});
                        await summary.focus();await p.keyboard.press('Enter');
                    }
                    await summary.focus();for(let i=0;i<count;i++)await p.keyboard.press('Tab');
                    assert.equal(await last.evaluate(e=>document.activeElement===e),true);await p.keyboard.press('Enter');await p.waitForURL(origin+target);
                    assert.equal(await p.locator('html').getAttribute('lang'),f.collections[count-1].lang);
                    assert.equal(await p.locator('nav.languages details').getAttribute('open'),null);
                    assert.ok((await geometry(p)).scroll<=width+1);
                    await p.goto(origin+f.current.entry.slice(1)+'unmapped/');
                    assert.equal(await p.locator('nav.languages').count(),0);row.activated=true;
                }else if(stage==='candidate')assert.equal(compact,false);
                console.log(JSON.stringify(row));
            }finally{await context.close();}
        }
    });
    return manifest;
}
try{
    await verifyLicense();
    for(const kind of ['mdn','rtl-stress']){
        const f=await makeFixture(kind);
        for(const base of newCli?['/','/project/']:['/']){
            const counts=process.env.LUME_MENU_FOCUSED==='1'?[f.routes.length]:newCli?[0,2,3,4,f.routes.length]:[2,3,4,f.routes.length];
            for(const count of counts){
                const old=await audit(f,kind,base,count,oldCli,'baseline');
                if(newCli){
                    const revised=await audit(f,kind,base,count,newCli,'candidate');
                    assert.deepEqual(Object.keys(revised).sort(),Object.keys(old).sort());
                    const changed=Object.keys(old).filter(k=>old[k]!==revised[k]);
                    if(count<4)assert.deepEqual(changed,[]);
                    else assert.ok(changed.includes('_lume/site.css')&&changed.length===count+1&&changed.every(k=>k==='_lume/site.css'||f.routes.slice(0,count).some(r=>k===r.slice(1)+'index.html')));
                    console.log(JSON.stringify({kind,base,count,files:Object.keys(old).length,changed}));
                }
            }
        }
    }
}finally{await browser.close();await rm(root,{recursive:true,force:true});}
