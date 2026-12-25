// Compare two disposable installed-package consumers. Run with
// node verify-output.mjs <baseline-dir> <candidate-dir>.
import assert from 'node:assert/strict';
import {mkdir,writeFile,readdir,readFile} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const [old,next]=process.argv.slice(2).map(p=>resolve(p));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const put=async(root,file,contents)=>{await mkdir(dirname(join(root,file)),{recursive:true});await writeFile(join(root,file),contents)};
const files=async root=>Object.fromEntries(await Promise.all((await readdir(root,{recursive:true,withFileTypes:true})).filter(e=>e.isFile()).map(async e=>{const file=join(e.parentPath,e.name);return [file.slice(root.length+1),sha(await readFile(file))]})));
const cli=(root,command)=>execFileSync(process.execPath,[join(root,'node_modules/lume-docs/src/cli.js'),command],{cwd:root,encoding:'utf8'});
const build=async(root)=>{cli(root,'check');cli(root,'build');return files(join(root,'dist-docs'))};
for(const root of [old,next]){
    // Both packages have the same ESM runtime exports and identity helper.
    const api=await import(pathToFileURL(join(root,'node_modules/lume-docs/src/index.js')));
    assert.deepEqual(Object.keys(api).sort(),['build','check','defaultMessages','defineConfig','normalizeConfig']);
    const cfg={title:'identity'};assert.equal(api.defineConfig(cfg),cfg);
    cli(root,'init');
    if(root===next){
        assert((await readFile(join(root,'lume.config.mjs'),'utf8')).includes("@type {import('lume-docs').Config}"));
        execFileSync(process.execPath,[join(root,'node_modules/typescript/bin/tsc'),'--strict','--target','ES2022','--allowJs','--checkJs','--noEmit','--module','NodeNext','lume.config.mjs'],{cwd:root});
    }
}
const defaults=await build(old);assert.deepEqual(await build(next),defaults);
for(const root of [old,next])await put(root,'lume.config.mjs',"export default {title:'My project',siteUrl:undefined,base:undefined,source:undefined,theme:{logo:undefined,pageLinks:undefined},search:undefined};\n");
assert.deepEqual(await build(old),defaults);assert.deepEqual(await build(next),defaults);
for(const root of [old,next]){
    const api=await import(pathToFileURL(join(root,'node_modules/lume-docs/src/index.js')));
    for(const rejected of [
        {frontmatter:null}, {search:null}, {messages:{search:undefined}},
        {collections:[{label:undefined,source:'en',entry:'/en/'},{label:'Arabic',source:'ar',entry:'/ar/'}]}
    ])await assert.rejects(api.normalizeConfig(rejected,root));
    assert.deepEqual(await files(join(root,'dist-docs')),defaults);
}
const fixture={
    'en/index.md':'---\ntitle: English frontmatter\n---\n\n[Guide](guide.md#start)\n',
    'en/guide.md':'# Guide\n\n## Start\n\n> [!NOTE]\n> Read the guide.\n\n```js snippet=example\n```\n',
    'ar/index.md':'# العربية\n\n[الدليل](guide.md#start)\n',
    'ar/guide.md':'# الدليل\n\n## Start\n\nمثال\n',
    'source.mjs':'export const value=1;\n',
    'theme.css':'body { line-height: 1.5; }\n',
};
const config=base=>`import {defineConfig} from 'lume-docs';
export default defineConfig({
 title:'Example',base:${JSON.stringify(base)},siteUrl:'https://example.test'+${JSON.stringify(base)},sitemap:true,frontmatter:true,search:'body',callouts:true,headingIds:'github',
 theme:{brand:'Example',css:'theme.css',logo:undefined,links:[{text:'English',href:'/en/',lang:'en',dir:undefined}],pageLinks({file,route,title,collection}) {return [{text:collection+' / '+title,href:route}]}},
 collections:[{label:'English',source:'en',entry:'/en/',lang:'en',frontmatter:null,search:null,headingIds:null,navigation:[{title:'Docs',directory:'.'}],snippets:{example:'source.mjs'},downloads:['source.mjs'],headingAliases:{'guide.md':{old:'start'}}},
 {label:'العربية',source:'ar',entry:'/ar/',lang:'ar',dir:'rtl',messages:{languages:'اللغات',search:'بحث'},noindex:true}],
 source:undefined,downloads:undefined,translations:[['/en/','/ar/'],['/en/guide/','/ar/guide/']],redirects:{'/old/':'/en/guide/#old'}
});\n`;
for(const root of [old,next])for(const [file,content] of Object.entries(fixture))await put(root,file,content);
let compared=Object.keys(defaults).length;
for(const base of ['/','/project/']){
    for(const root of [old,next])await put(root,'lume.config.mjs',config(base));
    const original=await build(old);assert.deepEqual(await build(next),original);compared+=Object.keys(original).length;
    assert((await readFile(join(next,'dist-docs/en/index.html'),'utf8')).includes('English frontmatter</h1>'));
    // Compile a real TypeScript API client, then run the emitted ESM. CLI
    // config remains mjs; the compile step is entirely consumer-owned.
    await put(next,'api.mts',`import {build,check,normalizeConfig,defineConfig} from 'lume-docs';\nimport type {Config} from 'lume-docs';\n${config(base).replace("import {defineConfig} from 'lume-docs';\n","").replace('export default defineConfig({','const config = {').replace(/\}\);\n$/, '} satisfies Config;\n')}\nconst resolved=await normalizeConfig(config);\nconst checked=await check(config);\nconst built=await build(defineConfig(config));\nif(checked.pages!==4||built.pages!==4||resolved.base!==config.base||resolved.collections?.[0].frontmatter!==true||resolved.collections?.[0].search!=='body'||resolved.collections?.[0].headingIds!=='github'||!built.outDir.endsWith('dist-docs'))throw Error('Unexpected result');\n`);
    execFileSync(process.execPath,[join(next,'node_modules/typescript/bin/tsc'),'--strict','--target','ES2022','--module','NodeNext','api.mts'],{cwd:next,stdio:'inherit'});
    execFileSync(process.execPath,['api.mjs'],{cwd:next,stdio:'inherit'});
    assert.deepEqual(await files(join(next,'dist-docs')),original);
    console.log(base+': '+Object.keys(original).length+' byte-identical output files; compiled JS API matches CLI');
}
console.log('Default init and rich two-mount comparison: '+compared+' identical output files');
