// Copy this verifier and docs/reference/openapi-generate.mjs (as generate.mjs)
// into an isolated consumer with the pinned npm dev tools described in the guide.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { checkBundle, generate } from './generate.mjs';
import { chromium } from 'playwright';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const source = await fs.readFile('github.json');
assert.equal(hash(source), '4dce9e1717057156657c7206ad42bff60f6ca1e6982a4525d75ad5fcc2f1ceb3');
const license = await fs.readFile('github.LICENSE', 'utf8');
const blob = createHash('sha1').update('blob ' + Buffer.byteLength(license) + '\0').update(license).digest('hex');
assert.equal(blob, 'b50625eb63949013cae604b1cadd42cfa1eaf825');
const original = JSON.parse(source);
const document = structuredClone(original);
const selected = ['/repos/{owner}/{repo}/issues', '/repos/{owner}/{repo}/issues/{issue_number}', '/repos/{owner}/{repo}/languages'];
document.paths = Object.fromEntries(selected.map(p => [p, original.paths[p]]));
const methods = ['get', 'post', 'patch'];
const operations = selected.flatMap(p => methods.filter(m => original.paths[p][m]).map(m => [p,m,original.paths[p][m]]));
assert.equal(operations.length, 5);
const filename = op => op.operationId.replaceAll('/', '-') + '.md'; // these five IDs are already lowercase
const resolve = item => item?.$ref ? resolve(item.$ref.slice(2).split('/').reduce((o,k)=>o[k.replaceAll('~1','/').replaceAll('~0','~')],original)) : item;
const jsonBlocks = md => [...md.matchAll(/^`{3}json\n([\s\S]*?)\n`{3}$/gm)].map(m=>JSON.parse(m[1]));
const section = (md, title) => md.split('\n## '+title+'\n')[1]?.split('\n## ')[0] ?? '';
const counts = {operations:0,parameters:0,requiredParameters:0,optionalParameters:0,requestBodies:0,requestProperties:0,responseStatuses:0,responseMedia:0,schemaNames:0,authoredExamples:0};
const exactExample = (value, blocks) => {
    assert(blocks.some(block=>{try{assert.deepEqual(block,value);return true}catch{return false}}), 'Authored JSON example missing');
    counts.authoredExamples++;
};
const verifyMedia = (content, md, blocks) => {
    for (const [media, item] of Object.entries(content ?? {})) {
        assert(md.includes('`'+media+'`'), 'Missing media: '+media);
        const schema = item.schema;
        const ref = schema?.$ref ?? schema?.items?.$ref;
        if (ref) {
            assert(md.includes('schema: `'+ref.split('/').at(-1)+'`') || md.includes('Schema `'+ref.split('/').at(-1)+'` is shown above.'), 'Missing schema label: '+ref);
            counts.schemaNames++;
        }
        for (const val of Object.values(item.examples ?? {})) {
            const example = resolve(val);
            if (Object.hasOwn(example,'value')) exactExample(example.value,blocks);
        }
        if (Object.hasOwn(item,'example')) exactExample(item.example, blocks);
    }
};
await fs.mkdir('docs',{recursive:true});
await fs.writeFile('docs/index.md','# Guide\n\nSample of five operations from the pinned GitHub REST description. [Source](https://github.com/github/rest-api-description/tree/969698b2f8d0d511d3ed208a3868d0772d4f5df6) and [license](license.md).\n\n[API reference](api/index.md) · [Request fields](api/issues-create.md#request-body) · [Schemas](api/issues-create.md#schemas).\n');
await fs.writeFile('docs/license.md','# Source license\n\n'+license);
await fs.writeFile('lume.config.mjs', "export default {title:'GitHub API sample',source:'docs',base:process.env.DOCS_BASE||'/',search:'body',headingIds:'github',navigation:[{title:'Guide',pages:[{file:'index.md'},{file:'license.md'}]},{title:'API reference',directory:'api'}]}\n");
// The reviewed input must remain a data-only plain bundled object; don't
// grant Scalar a base directory or permit remote reference fetching.
let attemptedFetches=0;
const fetchOriginal=globalThis.fetch;
globalThis.fetch=()=>{attemptedFetches++;throw Error('Network disabled for fixture generation')};
checkBundle(original);
for(const invalid of [
    {$ref:'https://example.invalid/schema.json'},{$ref:'../private.json'},{$ref:'#/components/missing'},{$id:'https://example.invalid/'},{$self:'other.json'},{$dynamicRef:'#foo'}, {externalValue:'https://example.invalid/example'}
]) {
    const test={openapi:'3.0.3',info:{title:'test',version:'1'},paths:{},invalid};
    assert.throws(()=>checkBundle(test));
}
await generate(document);
for (const [path,method,op] of operations) {
    const md=await fs.readFile(join('docs/api',filename(op)),'utf8');
    assert(md.startsWith('# '+op.summary+'\n'));
    for (const [name,value] of [['Method',method.toUpperCase()],['Path',path],['Operation ID',op.operationId]]) {
        assert(md.includes('**'+name+':**\xA0`'+value+'`'));
    }
    counts.operations++;
    // Compare requiredness at each effective location, including path-level defaults.
    const params=new Map();
    for(const param of [...(original.paths[path].parameters??[]),...(op.parameters??[])].map(resolve)) params.set(param.in+':'+param.name,param);
    for(const param of params.values()) {
        const area=section(md,param.in[0].toUpperCase()+param.in.slice(1)+' parameters');
        assert(area.includes('- **`'+param.name+'`'+(param.required?' (required)':'')+'**:'), 'Missing requiredness: '+param.name);
        counts.parameters++; counts[param.required?'requiredParameters':'optionalParameters']++;
    }
    if(op.requestBody){
        const body=resolve(op.requestBody), area=section(md,'Request body');
        assert(area.includes('**Required:** `'+(body.required===true)+'`'));
        counts.requestBodies++;verifyMedia(body.content,area,jsonBlocks(area));
        for(const item of Object.values(body.content)) {
            const schema=resolve(item.schema);
            for(const name of Object.keys(schema.properties??{})) {
                assert(area.includes('\n- **`'+name+'`'+(schema.required?.includes(name)?' (required)':'')+'**:'), 'Missing field: '+name);
                counts.requestProperties++;
            }
        }
    }
    const response=section(md,'Responses');
    // Use positions, because a multiline regex's $ can stop at the first line.
    const headings=[...response.matchAll(/^### ((?:\d{3}(?:,\s*)?)+)[^\n]*\n/gm)];
    const statuses=headings.flatMap(m=>m[1].match(/\d{3}/g)).sort();
    assert.deepEqual(statuses,Object.keys(op.responses).sort());
    counts.responseStatuses+=statuses.length;
    for (let i=0;i<headings.length;i++){
        const match=headings[i], area=response.slice(match.index,headings[i+1]?.index??response.length);
        for(const status of match[1].match(/\d{3}/g)){
            const res=resolve(op.responses[status]);
            verifyMedia(res.content,area,jsonBlocks(area));
            counts.responseMedia+=Object.keys(res.content??{}).length;
        }
    }
}
assert.equal(attemptedFetches,0);
const cli=(command,base)=>execFileSync(process.execPath,['node_modules/lume-docs/src/cli.js',command],{env:{...process.env,DOCS_BASE:base},encoding:'utf8'});
const inventory=async(dir)=>Object.fromEntries(await Promise.all((await fs.readdir(dir,{recursive:true,withFileTypes:true})).filter(e=>e.isFile()).map(async e=>{
    const p=join(e.parentPath,e.name);return [p.slice(dir.length+1),hash(await fs.readFile(p))];
})));
const firstMarkdown=await inventory('docs/api');
await fs.mkdir('unowned-reference',{recursive:true});
await fs.writeFile('unowned-reference/keep.md','# Authored page');
await assert.rejects(generate(document,'unowned-reference'),/not owned/);
assert.equal(await fs.readFile('unowned-reference/keep.md','utf8'),'# Authored page');
const colliding=structuredClone(document);colliding.paths[selected[0]].get.operationId=colliding.paths[selected[0]].post.operationId;
await assert.rejects(generate(colliding),/Duplicate or invalid/);
assert.deepEqual(await inventory('docs/api'),firstMarkdown);
const manifests={}; let reads=0,heads=0,links=0,fragments=0,searches=0;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,chromiumSandbox:true});
for(const base of ['/','/project/']){
    console.log(cli('check',base).trim(),cli('build',base).trim());
    const before=await inventory('dist-docs'); manifests[base]=before;
    await generate(document); assert.deepEqual(await inventory('docs/api'),firstMarkdown);
    cli('build',base); assert.deepEqual(await inventory('dist-docs'),before);
    globalThis.fetch=fetchOriginal;
    const entries=Object.keys(before);
    const reservation=createServer();
    await new Promise(r=>reservation.listen(0,'127.0.0.1',r));
    const port=reservation.address().port;
    await new Promise(r=>reservation.close(r));
    const server=spawn(process.execPath,['node_modules/lume-docs/src/cli.js','preview',String(port)],{env:{...process.env,DOCS_BASE:base},stdio:['ignore','pipe','pipe']});
    const origin='http://127.0.0.1:'+port;
    await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>{server.kill();reject(Error('Preview startup timeout'))},10000);
        server.stdout.on('data',data=>{if(String(data).includes('Preview:')){clearTimeout(timer);resolve()}});
        server.once('exit',code=>{clearTimeout(timer);reject(Error('Preview exited '+code))});
    });
    try{
        for(const file of entries.filter(f=>!f.startsWith('.'))){
            const url=origin+base+file.replace(/index\.html$/,'');
            const get=await fetch(url),head=await fetch(url,{method:'HEAD'});
            assert.equal(get.status,200);assert.equal(hash(Buffer.from(await get.arrayBuffer())),before[file]);reads++;
            assert.equal(head.status,200);assert.equal(head.headers.get('content-type'),get.headers.get('content-type'));heads++;
        }
        assert.equal((await fetch(origin+base+'api/not-here/')).status,404);
        const off=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:800}});
        for(const file of entries.filter(f=>f.endsWith('index.html'))){
            const page=await off.newPage();const route=base+file.replace(/index\.html$/,'');
            await page.goto(origin+route);
            const result=await page.locator('body').evaluate(body=>({
              links:[...body.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')),
              active:body.querySelectorAll('iframe,object,embed,form[action],script:not([src]),[onclick],[onerror]').length,
              reading:!!body.querySelector('main h1')
            }));
            assert(result.reading);assert.equal(result.active,0);
            if(route.includes('/api/')) assert.equal(await page.locator('script').count(),0);
            if(route.endsWith('/_search/')){assert(await page.locator('#search-controls').isHidden());assert(await page.locator('#search-results a[href="'+base+'api/issues-create/"]').isVisible());}
            for(const href of result.links){
                const u=new URL(href,origin+route); if(u.origin!==origin)continue;
                const target=u.pathname.slice(base.length)||'';
                const dest=target.endsWith('/')||target===''?target+'index.html':target;
                assert(entries.includes(dest),'Broken local link '+href);links++;
                if(u.hash){const html=await fs.readFile(join('dist-docs',dest),'utf8');assert(html.includes('id="'+decodeURIComponent(u.hash.slice(1))+'"'),'Broken local fragment '+href);fragments++;}
            }
            await page.close();
        }
        const linked=await off.newPage();await linked.goto(origin+base);
        await linked.getByRole('link',{name:'Request fields',exact:true}).click();
        assert.equal(linked.url(),origin+base+'api/issues-create/#request-body');
        assert(await linked.locator('#request-body').isVisible());
        await off.close();
        const on=await browser.newContext({viewport:{width:320,height:800}});
        const page=await on.newPage();await page.goto(origin+base+'_search/');
        for(const [query,slug] of [['Create an issue','issues-create'],['List repository languages','repos-list-languages'],['Update an issue','issues-update']]){
            const input=page.locator('input[type=search]');await input.fill(query);
            await page.waitForTimeout(150);
            assert.equal(await page.locator('#search-results li:not([hidden]) a').first().getAttribute('href'),base+'api/'+slug+'/','Wrong first search result '+query);searches++;
        }
        await page.locator('input[type=search]').fill('nonexistent-z9x7w2');
        assert.equal(await page.locator('#search-results li:not([hidden])').count(),0);
        await on.close();
    }finally{await new Promise(r=>{server.once('exit',r);server.kill()});globalThis.fetch=()=>{attemptedFetches++;throw Error('Network disabled for fixture generation')}}
}
await browser.close();
// Controlled deletion from a copied description: generated index, old page,
// static search entry and manifest must all lose the removed route.
const reduced=structuredClone(document);delete reduced.paths['/repos/{owner}/{repo}/issues/{issue_number}'].patch;
await generate(reduced);cli('build','/project/');
assert(!(await fs.readdir('docs/api')).includes('issues-update.md'));
assert(!(await fs.readdir('dist-docs/api')).includes('issues-update'));
assert(!(await fs.readFile('dist-docs/api/index.html','utf8')).includes('issues-update/'));
assert(!(await fs.readFile('dist-docs/_search/index.html','utf8')).includes('issues-update/'));
await generate(document);cli('build','/project/');assert.deepEqual(await inventory('dist-docs'),manifests['/project/']);
assert.equal(attemptedFetches,0);
globalThis.fetch=fetchOriginal;
console.log(JSON.stringify({counts,reads,heads,links,fragments,searches,files:Object.keys(manifests['/']).length,repeatedBuilds:true,staleRemoved:true,networkFetchesDuringGeneration:attemptedFetches},null,2));
