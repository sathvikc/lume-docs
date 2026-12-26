// Synthetic companion control (not an upstream documentation corpus):
// exercise explicit language and version choices together in installed HTML.
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {spawn,spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
const [cli,output]=process.argv.slice(2).map(x=>path.resolve(x));
assert.ok(cli&&output&&process.env.PLAYWRIGHT_CORE&&process.env.CHROMIUM);
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
const rows=[];
async function port(){const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
async function start(cli,root,p){
    const child=spawn(process.execPath,[cli,'preview',String(p)],{cwd:root,stdio:['ignore','pipe','pipe']});
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('preview start timeout')),10000);child.stdout.once('data',()=>{clearTimeout(timer);resolve();});child.once('exit',()=>{clearTimeout(timer);reject(Error('preview quit'));});});
    return child;
}
async function choose(page,label,target){
    await page.locator('.versions summary').focus();await page.keyboard.press('Enter');
    const count=await page.locator('.versions li a').count();
    for(let i=0;i<count;i++){
        await page.keyboard.press('Tab');
        if((await page.locator(':focus').textContent()).startsWith(label)){
            assert.equal(await page.locator(':focus').getAttribute('href'),new URL(target).pathname);
            await Promise.all([page.waitForURL(target),page.keyboard.press('Enter')]);return;
        }
    }throw Error('Version choice missing: '+label);
}
try{
    for(const base of ['/','/project/']){
        const root=await mkdtemp(path.join(os.tmpdir(),'lume-version-topic-language-')),context=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:760}});
        let child;
        try{
            const collections=[
                {label:'Current',source:'en',entry:'/en/',lang:'en'},
                {label:'Old',source:'en-old',entry:'/en-old/',lang:'en',noindex:true},
                {label:'Missing',source:'missing',entry:'/missing/',lang:'en'},
                {label:'العربية',source:'ar',entry:'/ar/',lang:'ar',dir:'rtl'},
                {label:'القديمة',source:'ar-old',entry:'/ar-old/',lang:'ar',dir:'rtl',noindex:true},
                {label:'Catalogue',source:'catalogue',entry:'/catalogue/',versioned:false}
            ];
            for(const c of collections){
                await mkdir(path.join(root,c.source));await writeFile(path.join(root,c.source,'index.md'),'# '+c.label+' introduction\n');
                if(c.versioned!==false){
                    const file=c.source.endsWith('-old')?'renamed':'topic';await writeFile(path.join(root,c.source,file+'.md'),'# '+(c.lang==='ar'?'موضوع':'Topic')+'\n');
                }
            }
            const cfg={base,entry:'/en/',collections,versionTopics:[['/en/topic/','/en-old/renamed/'],['/ar/topic/','/ar-old/renamed/']],translations:[['/en/topic/','/ar/topic/'],['/en-old/renamed/','/ar-old/renamed/']]};
            await writeFile(path.join(root,'lume.config.mjs'),'export default '+JSON.stringify(cfg));
            for(const cmd of ['check','build']){const r=spawnSync(process.execPath,[cli,cmd],{cwd:root,encoding:'utf8'});assert.equal(r.status,0,r.stderr);}
            const p=await port(),origin='http://127.0.0.1:'+p+base.slice(0,-1);child=await start(cli,root,p);
            const page=await context.newPage();await page.goto(origin+'/en/topic/');
            await page.locator('.versions summary').click();
            assert.equal(await page.locator('.versions li a').count(),3);
            assert.equal(await page.locator('.versions li a').last().textContent(),'Missing (introduction)');
            await page.locator('.versions summary').click();
            await choose(page,'Old',origin+'/en-old/renamed/');
            assert.equal(await page.locator('meta[name=robots]').getAttribute('content'),'noindex');
            const language=page.locator('.languages a[hreflang=ar]');assert.equal(await language.getAttribute('href'),base.slice(0,-1)+'/ar-old/renamed/');
            await language.focus();await Promise.all([page.waitForURL(origin+'/ar-old/renamed/'),page.keyboard.press('Enter')]);
            assert.equal(await page.locator('html').getAttribute('lang'),'ar');assert.equal(await page.locator('html').getAttribute('dir'),'rtl');
            await choose(page,'العربية',origin+'/ar/topic/');
            assert.equal(await page.locator('.versions li a').count(),2);
            await page.goto(origin+'/missing/topic/');await page.locator('.versions summary').click();
            assert.equal(await page.locator('.versions li a').first().textContent(),'Current (introduction)');
            await page.goto(origin+'/catalogue/');assert.equal(await page.locator('.versions').count(),0);
            rows.push({base,englishRenamed:true,arabicRenamed:true,sameReleaseTranslation:true,missingFallback:true,reusedFilenameBlocked:true,noindex:true,nonversionedExcluded:true,javaScript:false});
        }finally{
            await context.close();if(child){child.kill();await new Promise(r=>child.exitCode!==null?r():child.once('exit',r));}await rm(root,{recursive:true,force:true});
        }
    }
    await writeFile(output,JSON.stringify({browser:browser.version(),rows},null,2)+'\n');
}finally{await browser.close();}
