import test from 'node:test';
import assert from 'node:assert/strict';
import fs, {mkdtemp,mkdir,writeFile,readFile,readdir,rename,rm,symlink} from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const cli=fileURLToPath(new URL('../src/cli.js',import.meta.url));
async function setup(t){
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-inspect-'));
    t.after(()=>rm(root,{recursive:true,force:true}));
    const put=async(f,value)=>{const p=path.join(root,f);await mkdir(path.dirname(p),{recursive:true});await writeFile(p,value);};
    const run=(...args)=>spawnSync(process.execPath,[cli,...args],{cwd:root,encoding:'utf8'});
    return {root,put,run};
}
test('inspect is read-only, deterministic, selected-folder-only and never imports config',async t=>{
    const {root,put,run}=await setup(t);
    await put('lume.config.mjs',"throw Error('must not run');");await put('docs/ignored.md','# not selected');
    await put('pages/index.md','# Home\n\n[Setup](guide/setup.MD)\n\n![figure](image.png)\n');
    await put('pages/guide/setup.MD','# Setup');await put('pages/image.png','not decoded');
    await put('pages/other.mdx','throw Error()');await put('pages/reference.rst','.. include:: /etc/passwd');
    await put('pages/chapter.adoc','include::secret[]');await put('pages/book.ipynb','not parsed');await put('pages/note.markdown','# Not a supported suffix');
    await put('pages/theme.js','throw Error()');await put('pages/guide/.hidden.md','hidden');
    const r=run('inspect','pages','--json');assert.equal(r.status,0,r.stderr);
    assert.equal(run('inspect','--json','pages').stdout,r.stdout);
    const data=JSON.parse(r.stdout);
    assert.equal(data.source,'pages');assert.equal(data.ignored.hidden,1);
    assert.deepEqual(data.files.map(f=>[f.path,f.kind]),[['book.ipynb','unsupported-document'],['chapter.adoc','unsupported-document'],['guide/setup.MD','markdown'],['image.png','asset'],['index.md','markdown'],['note.markdown','unsupported-document'],['other.mdx','unsupported-document'],['reference.rst','unsupported-document'],['theme.js','unsupported-file']]);
    assert.deepEqual(data.files.find(f=>f.path==='index.md').findings,[]);
    assert.deepEqual((await readdir(root)).sort(),['docs','lume.config.mjs','pages']);
    assert.equal(await readFile(path.join(root,'pages/index.md'),'utf8'),'# Home\n\n[Setup](guide/setup.MD)\n\n![figure](image.png)\n');
    const human=run('inspect','pages');assert.equal(human.status,0,human.stderr);assert.match(human.stdout,/unsupported-document/);assert.match(human.stdout,/not a build check/i);
    assert.equal(run('inspect','--wat').status,1);assert.equal(run('inspect','pages','docs').status,1);
});
test('metadata, extension and file-reference findings are scoped and fence-aware',async t=>{
    const {put,run}=await setup(t);
    await put('docs/index.md',`---\ntitle: Home\nsidebar_position: 2\n---\n# Home\n\n:::note\n\n!!! tip\n\n<<< demo.js\n\nimport Widget from './x.js'\n\n<script>throw Error()</script>\n\n<!-- comment -->\n\n<details>\n<summary>Details</summary>\n\nWorks\n\n</details>\n\n\`:::note\`\n\n\\:::escaped\n\n\`\`\`md\n:::note\n!!! tip\n<<< file.js\nimport X from 'y'\n<script>bad</script>\n[bad](absent.md)\n\`\`\`\n\n\`\`\`{note}\nDirective body\n\`\`\`\n\n[missing](absent.md)\n\n[above](../secret.md)\n\n![remote](https://example.invalid/p.png)\n\n[route](/guide/)\n`);
    await put('docs/bad.md','---\ntitle: !evil bad\n---\n# Bad');
    await put('docs/draft.md','---\ndraft: true\n---\n# Draft');
    await put('docs/big.md',Buffer.alloc(2*1024*1024+1));await put('docs/invalid.md',Buffer.from([0xff]));
    const r=run('inspect','--json');assert.equal(r.status,0,r.stderr);
    const data=JSON.parse(r.stdout), files=Object.fromEntries(data.files.map(f=>[f.path,f]));
    const codes=files['index.md'].findings.map(f=>f.code);
    for(const code of ['frontmatter-candidate','ignored-metadata','possible-directive','possible-import','raw-html','missing-source-reference','unsafe-reference','remote-image'])assert.ok(codes.includes(code),code);
    assert.equal(codes.filter(c=>c==='possible-directive').length,4);
    assert.equal(codes.filter(c=>c==='possible-import').length,1);
    assert.equal(codes.filter(c=>c==='raw-html').length,1);
    assert.equal(codes.filter(c=>c==='missing-source-reference').length,1);
    assert.ok(files['bad.md'].findings.some(f=>f.code==='invalid-frontmatter'));assert.ok(files['draft.md'].findings.some(f=>f.code==='invalid-frontmatter'));
    assert.equal(files['big.md'].kind,'unscanned-markdown');assert.equal(files['invalid.md'].kind,'unscanned-markdown');
});
test('inspect refuses traversal and symlinks like build, never reads target',async t=>{
    const {root,put,run}=await setup(t);await put('outside.md','# secret');await put('docs/index.md','# Home');
    await symlink(path.join(root,'outside.md'),path.join(root,'docs/link.md'));
    assert.match(run('inspect').stderr,/Symlink is not allowed/);assert.equal(run('inspect','--json').status,1);assert.equal(run('inspect','--json').stdout,'');
    assert.match(run('inspect','../docs').stderr,/Invalid project path/);await symlink(path.join(root,'docs'),path.join(root,'linked'));assert.match(run('inspect','linked').stderr,/Symlink is not allowed/);
});
test('known reference labels, conditional landing metadata and ignored entries',async t=>{
    const {root,put,run}=await setup(t);
    await put('docs/index.md','---\nlayout: home\nhero:\n  text: Hello\nfeatures: []\ndraft: false\n---\n# Home\n\n[script][s]\n\n![svg][image]\n\n[wrong case](Guide.md)\n\n[s]: tool.js\n[image]: figure.svg\n');
    await put('docs/tool.js','throw Error()');await put('docs/figure.svg','<svg/>');await put('docs/guide.md','# Guide');
    await symlink(path.join(root,'outside.md'),path.join(root,'docs/.ignored'));
    const report=JSON.parse(run('inspect','--json').stdout), findings=report.files.find(f=>f.path==='index.md').findings;
    assert.equal(report.ignored.hidden,1);assert.equal(findings.filter(f=>f.code==='ignored-metadata').length,0);
    assert.deepEqual(findings.map(f=>[f.code,f.line]),[['frontmatter-candidate',1],['unsupported-reference',10],['unsupported-image',12],['missing-source-reference',14]]);
    assert.match(findings[1].message,/"tool.js"/);assert.match(findings[3].message,/"Guide.md"/);
    await put('docs/bad name.md','# Unsupported');assert.match(run('inspect').stderr,/Unsupported filename/);
});


test('inspect flags omitted conventional package legal files without guessing routes',async t=>{
    const {put,run}=await setup(t);
    await put('docs/index.md',`# Home

[License](LICENSE)
[Notice](legal/NOTICE)
[Copy](COPYING-MIT)
[Licence][lic]
[Existing](COPYING)
[Lowercase route](license)
[Absolute route](/LICENSE)
[Directory route](LICENSE/)
[Guide](guide)
[External](https://example.invalid/LICENSE)
[Above](../LICENSE)
[Potential page](legal/LICENSE)
[Potential directory](legal/COPYING)
[Potential readme directory](legal/LICENCE)
[Explicit fragment](NOTICE#legal)

[lic]: LICENCE

\`\`\`markdown
[Example](LICENSE)
\`\`\`
`);
    await put('docs/COPYING','Existing legal notice');
    await put('docs/legal/LICENSE.MD','# License page');
    await put('docs/legal/COPYING/index.md','# Copying page');
    await put('docs/legal/LICENCE/README.md','# Licence page');
    const result=run('inspect','docs','--json');assert.equal(result.status,0,result.stderr);
    assert.equal(run('inspect','docs','--json').stdout,result.stdout);
    const findings=JSON.parse(result.stdout).files.find(f=>f.path==='index.md').findings;
    assert.deepEqual(findings.map(f=>[f.code,f.line]),[
        ['missing-source-reference',3],['missing-source-reference',4],
        ['missing-source-reference',5],['missing-source-reference',6],
        ['unsupported-reference',7],['unsafe-reference',13]
    ]);
    for(const [i,file] of ['LICENSE','legal/NOTICE','COPYING-MIT','LICENCE','COPYING'].entries())assert.ok(findings[i].message.includes(JSON.stringify(file)));
});

test('inspect distinguishes valid mail links, malformed references and private-looking source names', async t => {
    const { put, run } = await setup(t);
    await put('docs/index.md', [
        '---', "'short label': example", 'zebra: true', 'alpha: true', '---',
        '# Home', '',
        '[Email](mailto:docs@example.invalid)', '',
        '[Bad port](https://example.invalid:99999/)', '',
        '[File transfer](ftp://example.invalid/text)', '',
        '[Protocol-relative link](//example.invalid/guide)', '',
        '[Query](guide.md?mode=print)', '',
        '![Fragment on figure](figure.png#part)', '',
        '[Malformed fragment](guide.md#%ZZ)', '',
        '[Non-ASCII source](café.md)', '',
        '[First missing](first.md) [Second missing](second.md) [Same missing](first.md)', '',
        '```', 'Normal code fence without a language', '```',
    ].join('\n'));
    await put('docs/guide.md', '# Guide');
    await put('docs/figure.png', 'filename should be recognized without decoding the asset');
    const result = run('inspect', '--json');
    assert.equal(result.status, 0, result.stderr);
    const findings = JSON.parse(result.stdout).files.find(file => file.path === 'index.md').findings;
    assert.equal(findings.filter(finding => finding.code === 'unsafe-reference').length, 6);
    const missing = findings.filter(finding => finding.code === 'missing-source-reference');
    assert.equal(missing.length, 3);
    assert(missing.some(finding => finding.message.includes('"first.md"')));
    assert(missing.some(finding => finding.message.includes('"second.md"')));
    assert(missing.every(finding => !finding.message.includes('café')));
    const human = run('inspect');
    assert.equal(human.status, 0, human.stderr);
    assert.match(human.stdout, /\[ignored-metadata\].*\(other key\)/);
    assert.match(human.stdout, /\[unsafe-reference\]/);
    assert.doesNotMatch(human.stdout, /mailto:|café/);
});

test('inspection stops at the documented inventory cap rather than reading a very large tree', async t => {
    const { root, put } = await setup(t);
    await put('docs/base.txt', '');
    const directory = path.join(root, 'docs');
    // Directory entries, not file sizes, are the cap. Keep the files empty.
    for (let start = 0; start < 20_000; start += 256) {
        const end = Math.min(start + 256, 20_000);
        await Promise.all(Array.from({ length: end - start }, (_, index) =>
            writeFile(path.join(directory, 'note-' + (start + index) + '.txt'), '')));
    }
    const { inspectSource } = await import('../src/inspect.js');
    await assert.rejects(inspectSource('docs', root), /Source inventory exceeds 20,000 nonhidden entries/);
    await rm(path.join(directory, 'base.txt'));
    const result = await inspectSource('docs', root);
    assert.equal(result.files.length, 20_000);
    assert.equal(result.counts.asset, 20_000);
});

test('inspection refuses a source that stops being a regular file after inventory',async t=>{
    const {root,put}=await setup(t);
    await put('docs/index.md','# Author draft');
    const file=path.join(root,'docs/index.md'), retained=path.join(root,'retained.md');
    const original=fs.lstat;
    const mock=t.mock.method(fs,'lstat',async(name,...args)=>{
        if(name===file){
            await rename(file,retained);
            await mkdir(file);
        }
        return original(name,...args);
    });
    syncBuiltinESMExports();
    try {
        const {inspectSource}=await import('../src/inspect.js');
        await assert.rejects(inspectSource('docs',root),/Source file changed during inventory: index.md/);
        assert.equal(await readFile(retained,'utf8'),'# Author draft');
    } finally {
        mock.mock.restore();
        syncBuiltinESMExports();
    }
});

test('inspection rechecks bytes when a Markdown file grows between stat and read',async t=>{
    const {root,put}=await setup(t);
    await put('docs/index.md','# Small initial document');
    const file=path.join(root,'docs/index.md');
    const original=fs.readFile;
    const grown=Buffer.alloc(2*1024*1024+1,0x61);
    const mock=t.mock.method(fs,'readFile',async(name,...args)=>{
        if(name===file)await writeFile(file,grown);
        return original(name,...args);
    });
    syncBuiltinESMExports();
    try {
        const {inspectSource}=await import('../src/inspect.js');
        const result=await inspectSource('docs',root);
        assert.equal(result.counts['unscanned-markdown'],1);
        assert.equal(result.files[0].findings[0].code,'size-limit');
    } finally {
        mock.mock.restore();
        syncBuiltinESMExports();
    }
});

test('inspection reports a bounded host parser failure and still processes sibling Markdown',async t=>{
    const {root,put,run}=await setup(t);
    await put('docs/index.md','# Sibling guide');
    await put('docs/deep.md','> '.repeat(1200)+'A nested quote.\n');

    const normal=run('inspect','--json');
    assert.equal(normal.status,0,normal.stderr);
    assert.deepEqual(JSON.parse(normal.stdout).files.map(({path,kind})=>[path,kind]),[
        ['deep.md','markdown'],['index.md','markdown'],
    ]);

    // The same valid local input runs under the default stack. Constrain the
    // child only so the real parser's error can be handled predictably.
    const constrained=spawnSync(process.execPath,['--stack-size=256',cli,'inspect','--json'],{
        cwd:root,encoding:'utf8',timeout:8000,
    });
    assert.equal(constrained.status,0,constrained.stderr);
    const [nested,sibling]=JSON.parse(constrained.stdout).files;
    assert.equal(nested.path,'deep.md');
    assert.equal(nested.kind,'unscanned-markdown');
    assert.deepEqual(nested.findings.map(({code,line})=>[code,line]),[['parse-failure',1]]);
    assert.deepEqual(sibling,{path:'index.md',kind:'markdown',findings:[]});
});
