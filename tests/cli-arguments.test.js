import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,readdir,lstat,rm,symlink,rename} from 'node:fs/promises';
import {spawn,spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import {once} from 'node:events';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
const cli=fileURLToPath(new URL('../src/cli.js',import.meta.url));
const run=(root,...args)=>spawnSync(process.execPath,[cli,...args],{cwd:root,encoding:'utf8',timeout:8000});
const flushSupport = fileURLToPath(new URL('./support/coverage-flush.mjs', import.meta.url));
function childCli(t, root, ...args) {
    const child = spawn(process.execPath, ['--import', flushSupport, cli, ...args], {
        cwd: root, stdio: ['ignore', 'pipe', 'pipe', 'ipc']
    });
    t.after(async () => {
        if (child.exitCode !== null || child.signalCode !== null) return;
        const stopped = once(child, 'close');
        child.kill();
        await stopped;
    });
    return child;
}
async function recordChildCoverage(child) {
    if (!process.env.NODE_V8_COVERAGE) return;
    const ack = once(child, 'message', { signal: AbortSignal.timeout(4000) });
    child.send('flush-lume-docs-coverage');
    const [message] = await ack;
    assert.equal(message, 'lume-docs-coverage-saved');
}

async function fixture(t){
    const root=await mkdtemp(path.join(os.tmpdir(),'lume-cli-args-'));
    t.after(()=>rm(root,{recursive:true,force:true}));return root;
}
async function absent(file){await assert.rejects(lstat(file),{code:'ENOENT'});}
function refused(result,reason=/Usage:/){assert.equal(result.status,1,JSON.stringify(result));assert.match(result.stderr,reason);assert.equal(result.stdout,'');}

test('init rejects unexpected operands/options before creating files and retains existing no-overwrite behavior',async t=>{
    const root=await fixture(t);
    await writeFile(path.join(root,'README.md'),'Existing package');
    for(const arg of ['docs-new','--help','--unknown','']){
        refused(run(root,'init',arg));assert.deepEqual(await readdir(root),['README.md']);
    }
    assert.equal(run(root,'init').status,0);
    const config=await readFile(path.join(root,'lume.config.mjs'),'utf8'),page=await readFile(path.join(root,'docs/index.md'),'utf8');
    refused(run(root,'init'),/Already exists/);
    assert.equal(await readFile(path.join(root,'lume.config.mjs'),'utf8'),config);
    assert.equal(await readFile(path.join(root,'docs/index.md'),'utf8'),page);
    assert.equal(await readFile(path.join(root,'README.md'),'utf8'),'Existing package');
    const existing=await fixture(t);await mkdir(path.join(existing,'docs'));await writeFile(path.join(existing,'docs/index.md'),'Original index');
    refused(run(existing,'init'),/Already exists/);await absent(path.join(existing,'lume.config.mjs'));
    assert.equal(await readFile(path.join(existing,'docs/index.md'),'utf8'),'Original index');
    const linked=await fixture(t),target=await fixture(t);await symlink(target,path.join(linked,'docs'),'dir');
    refused(run(linked,'init'),/Invalid docs directory/);await absent(path.join(linked,'lume.config.mjs'));assert.deepEqual(await readdir(target),[]);
});

test('invalid CLI arguments never import config or change last-good output; documented commands still work',async t=>{
    const root=await fixture(t);await mkdir(path.join(root,'docs'));const page=path.join(root,'docs/index.md');
    await writeFile(page,'# Old page');
    await writeFile(path.join(root,'lume.config.mjs'),"import {appendFileSync} from 'node:fs'; appendFileSync('canary.txt','loaded\\n'); export default {base:'/project/'};");
    assert.equal(run(root,'build').status,0);
    const output=path.join(root,'dist-docs/index.html'),old=await readFile(output),canary=path.join(root,'canary.txt');
    await rm(canary);await writeFile(page,'# New page');
    const bad=[['build','--unknown'],['build','docs'],['build','--all-links'],['check','--unknown'],['check','docs'],['check','--all-links','--all-links'],['check','--all-links','extra'],['--help','extra'],['--version','extra'],['preview','--unknown'],['preview','0x104d'],['preview','+4173'],['preview','4173\n'],['preview','4173','--watch','--watch'],['preview','1','2'],['serve','--watch'],['serve','0x104d'],['serve','4173\n'],['serve','0','1']];
    for(const args of bad){refused(run(root,...args));await absent(canary);assert.deepEqual(await readFile(output),old);}
    for(const args of [['preview','0'],['preview','65536'],['serve','65536']]){refused(run(root,...args),/Invalid port/);await absent(canary);assert.deepEqual(await readFile(output),old);}
    assert.equal(run(root,'--help').status,0);assert.match(run(root,'--version').stdout,/^0\.\d+\.\d+\n$/);await absent(canary);
    assert.equal(run(root,'check').status,0);assert.equal(run(root,'check','--all-links').status,0);assert.deepEqual(await readFile(output),old);
    assert.equal(run(root,'build').status,0);assert.match((await readFile(output,'utf8')),/<h1>New page<\/h1>/);
    assert.equal(await readFile(canary,'utf8'),'loaded\nloaded\nloaded\n');
});

test('bare help succeeds and an unknown command fails without loading config', async t => {
    const root = await fixture(t);
    await writeFile(path.join(root, 'lume.config.mjs'), 'throw new Error("Config must not load");');
    for (const [args, status] of [[[], 0], [['--help'], 0], [['deploy'], 1]]) {
        const result = run(root, ...args);
        assert.equal(result.status, status, result.stderr);
        assert.match(result.stdout, /^Usage: lume-docs init/);
        assert.equal(result.stderr, '');
    }
    assert.deepEqual(await readdir(root), ['lume.config.mjs']);
});

test('check, build and serve report pinned historical omissions, not a successful silent link', async t => {
    const root = await fixture(t);
    await mkdir(path.join(root, 'docs'));
    await writeFile(path.join(root, 'docs/index.md'), '# Home\n\n[Old guide](missing.md)');
    const commit = 'a'.repeat(40);
    const config = { githubSource: { repository: 'owner/docs', commit }, unavailableLinks: [{ file: 'index.md', href: 'missing.md' }] };
    const configPath = path.join(root, 'lume.config.mjs');
    await writeFile(configPath, 'export const config = ' + JSON.stringify(config));
    refused(run(root, 'check'), /must use a default export/);
    await writeFile(configPath, 'export default ' + JSON.stringify(config));
    for (const command of ['check', 'build']) {
        const result = run(root, command);
        assert.equal(result.status, 0);
        assert.match(result.stderr, /Unavailable source link: index.md → missing.md/);
        assert.ok(result.stderr.includes(commit));
    }
    const child = childCli(t, root, 'serve', '0');
    const error = once(child.stderr, 'data');
    const [printed] = await once(child.stdout, 'data');
    const url = /http:\/\/127\.0\.0\.1:\d+\//.exec(String(printed))[0];
    const [warning] = await error;
    assert.match(String(warning), /Unavailable source link: index.md → missing.md/);
    assert.match(await (await fetch(url)).text(), /not available in this version/);
    await recordChildCoverage(child);
});

async function freePort(){
    const server = createServer();
    await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject));
    const {port} = server.address();
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    return port;
}

test('watched CLI signals an interrupted output swap and recovers without writing unreadable output', { timeout: 16000 }, async t => {
    const root = await fixture(t);
    await mkdir(path.join(root, 'docs'));
    await writeFile(path.join(root, 'docs/index.md'), '# Original page');
    // A defined default export can explicitly ask for the defaults.
    await writeFile(path.join(root, 'lume.config.mjs'), 'export default undefined');
    const port = await freePort();
    const child = childCli(t, root, 'preview', String(port), '--watch');
    await new Promise((resolve, reject) => {
        let stdout = '';
        child.stdout.on('data', chunk => { stdout += chunk; if (stdout.includes('Preview:')) resolve(); });
        child.once('error', reject);
        child.once('exit', code => reject(new Error('preview exited with ' + code)));
    });
    const url = 'http://127.0.0.1:' + port + '/';
    assert.match(await (await fetch(url)).text(), /Original page/);
    const output = path.join(root, 'dist-docs'), saved = path.join(root, 'saved-output');
    const lock = path.join(root, '.lume-build-lock');
    await mkdir(lock);
    await rename(output, saved);
    try {
        const outage = await fetch(url);
        assert.equal(outage.status, 503);
        assert.equal(outage.headers.get('retry-after'), '1');
        assert.match(await outage.text(), /Refresh after the build finishes/);
    } finally {
        await rename(saved, output);
        await rm(lock, { recursive: true });
    }
    const recovered = await fetch(url);
    assert.equal(recovered.status, 200);
    assert.match(await recovered.text(), /Original page/);
    await recordChildCoverage(child);
});

test('static CLI preview returns the generated 404 and omits HEAD bodies', { timeout: 12000 }, async t => {
    const root = await fixture(t);
    await mkdir(path.join(root, 'docs'));
    await writeFile(path.join(root, 'docs/index.md'), '# My package');
    assert.equal(run(root, 'build').status, 0);
    const port = await freePort();
    const child = childCli(t, root, 'preview', String(port));
    await new Promise((resolve, reject) => {
        let stdout = '';
        child.stdout.on('data', chunk => { stdout += chunk; if (stdout.includes('Preview:')) resolve(); });
        child.once('error', reject);
        child.once('exit', code => reject(new Error('preview exited with ' + code)));
    });
    const origin = 'http://127.0.0.1:' + port;
    const rootHead = await fetch(origin + '/', { method: 'HEAD' });
    assert.equal(rootHead.status, 200);
    assert.equal(await rootHead.text(), '');
    const missing = await fetch(origin + '/no-such-guide/');
    assert.equal(missing.status, 404);
    const generated = await readFile(path.join(root, 'dist-docs/404.html'), 'utf8');
    assert.equal(await missing.text(), generated);
    const headerOnly = await fetch(origin + '/no-such-guide/', { method: 'HEAD' });
    assert.equal(headerOnly.status, 404);
    assert.equal(await headerOnly.text(), '');
    await recordChildCoverage(child);
});
