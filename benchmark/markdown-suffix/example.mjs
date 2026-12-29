import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const [pkg,output]=process.argv.slice(2).map(p=>path.resolve(p));
const {serve}=await import(pathToFileURL(path.join(pkg,'src/index.js')));
const root=await mkdtemp(path.join(tmpdir(),'markdown-suffix-demo-'));await mkdir(path.join(root,'docs'));await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
try{
 await writeFile(path.join(root,'docs','README.markdown'),'# Workshop guide\n\nUse a mix of `.md` and `.markdown` files without renaming either.\n\n[Open setup](setup.md#first-step)');
 await writeFile(path.join(root,'docs','setup.md'),'# Setup\n\n## First step\n\nYour links stay the same.\n\n[Back to the guide](README.markdown)');
 const handle=await serve({title:'Mixed Markdown example',base:'/project/',search:true},root,{port:0});
 try{const page=await browser.newPage({viewport:{width:390,height:844},javaScriptEnabled:false});await page.goto(handle.url);await page.screenshot({path:path.join(output,'mixed-home.png')});await page.getByRole('link',{name:'Open setup'}).click();assert.ok(page.url().endsWith('/project/setup/#user-content-first-step'));await page.screenshot({path:path.join(output,'mixed-linked-page.png')});await page.getByRole('link',{name:'Back to the guide'}).click();assert.equal(page.url(),handle.url);await page.close();}finally{await handle.close();}
}finally{await browser.close();await rm(root,{recursive:true,force:true});}
