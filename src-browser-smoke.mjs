// Run explicitly with PLAYWRIGHT_CORE (absolute module path) and CHROMIUM.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath,pathToFileURL } from 'node:url';
import { build } from './src/index.js';
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const root=await mkdtemp(path.join(os.tmpdir(),'lume-browser-'));
const cli=fileURLToPath(new URL('./src/cli.js',import.meta.url));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
    await mkdir(path.join(root,'docs'));
    await writeFile(path.join(root,'docs/index.md'),'# Home\n\n[Guide](guide.md#start)\n\n\`<script>\`');
    await writeFile(path.join(root,'docs/guide.md'),'# Guide\n\n## Start\n\n[Home](index.md)');
    for(const base of ['/','/nested/']){
        await writeFile(path.join(root,'lume.config.mjs'),'export default '+JSON.stringify({base})+';');
        await build({base},root);
        const child=spawn(process.execPath,[cli,'preview','4189'],{cwd:root,stdio:['ignore','pipe','inherit']});
        try{
            await new Promise((res,rej)=>{child.stdout.once('data',res);child.once('exit',rej);});
            const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:800}});
            const page=await context.newPage(),errors=[];
            page.on('pageerror',e=>errors.push(e.message));
            await page.goto('http://127.0.0.1:4189'+base);
            assert.equal(await page.locator('h1').textContent(),'Home');
            assert.equal(await page.locator('script').count(),0);
            assert.equal(await page.locator('code').textContent(),'<script>');
            await page.keyboard.press('Tab');
            assert.equal(await page.locator(':focus').textContent(),'Skip to content');
            await page.getByRole('link',{name:'Guide',exact:true}).last().click();
            assert.match(page.url(),/guide\/#user-content-start$/);
            assert.equal(await page.locator('#user-content-start').textContent(),'Start');
            const sizes=await page.locator('html').evaluate(el=>[el.clientWidth,el.scrollWidth]);assert.equal(sizes[0],sizes[1]);
            assert.equal(errors.length,0);
            assert.equal((await context.request.get('http://127.0.0.1:4189'+base+'missing/')).status(),404);
            await context.close();
            console.log('PASS',base,'no JS, keyboard, anchors, 320px, 404');
        }finally{child.kill();await new Promise(res=>child.once('exit',res));}
    }
}finally{await browser.close();await rm(root,{recursive:true,force:true});}
