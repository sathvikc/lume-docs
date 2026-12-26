// Actual browser navigation on generated trailing-dot routes. Installed API
// serves on loopback; the same generated index and article bytes are checked.
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import os from 'node:os';
const [packageDir,playwright,chrome]=process.argv.slice(2).map(p=>path.resolve(p));
const {build,serve}=await import(pathToFileURL(path.join(packageDir,'src/index.js')));
const {chromium}=await import(pathToFileURL(playwright));
const browser=await chromium.launch({executablePath:chrome,headless:true,chromiumSandbox:true});
const receipts=[];
try{
 for(const base of ['/','/project/']){
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-dot-browser-'));
    let handle;
    try{
        await mkdir(path.join(root,'docs'));
        await writeFile(path.join(root,'docs/index.md'),'# Home\n\n[Dotted article](foo..md)\n');
        await writeFile(path.join(root,'docs/foo..md'),'# Dotted article\n\nConfirmed content.\n');
        await build({base},root);handle=await serve({base},root,{port:0});
        const origin=new URL(handle.url).origin,expected=await readFile(path.join(root,'dist-docs/foo./index.html'));
        for(const javaScriptEnabled of [false,true]){
            const ctx=await browser.newContext({javaScriptEnabled}),page=await ctx.newPage();
            try{
                await page.goto(handle.url);await page.getByRole('article').getByRole('link',{name:'Dotted article'}).click();
                await page.waitForURL(origin+base+'foo./');
                await page.getByRole('heading',{name:'Dotted article',exact:true}).waitFor();
                assert.equal(await page.getByRole('article').getByText('Confirmed content.').count(),1);
                const encoded=await page.goto(origin+base+'foo%2e/');
                assert.equal(encoded.status(),200);assert.deepEqual(await encoded.body(),expected);
                const missing=await page.goto(origin+base+'missing./');
                assert.equal(missing.status(),404);
                receipts.push({base,javaScriptEnabled,linkNavigation:true,encodedBodyExact:true,missingStatus:404});
            }finally{await ctx.close();}
        }
    }finally{await handle?.close();await rm(root,{recursive:true,force:true});}
 }
}finally{await browser.close();}
console.log(JSON.stringify(receipts,null,2));
