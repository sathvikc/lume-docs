import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,readdir,lstat,rm,symlink,rename} from 'node:fs/promises';
import {spawn,spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {request} from 'node:http';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
const cli=fileURLToPath(new URL('../src/cli.js',import.meta.url));
const run=(root,...args)=>spawnSync(process.execPath,[cli,...args],{cwd:root,encoding:'utf8',timeout:8000});
const flushSupport = fileURLToPath(new URL('./support/coverage-flush.mjs', import.meta.url));
function childCli(t, root, ...args) {
    const useDefault = args[0] === '--probe-default-port';
    if (useDefault) args.shift();
    const child = spawn(process.execPath, ['--import', flushSupport, cli, ...args], {
        cwd: root, stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
        env: { ...process.env, LUME_DOCS_TEST_DEFAULT_PORT: useDefault ? '1' : '0' }
    });
    t.after(async () => {
        if (child.exitCode !== null || child.signalCode !== null) return;
        const stopped = once(child, 'close');
        child.kill();
        await stopped;
    });
    return child;
}
function childOutput(child, marker) {
    return new Promise((resolve, reject) => {
        let stdout = '';
        const onData = chunk => {
            stdout += chunk;
            if (!stdout.includes(marker)) return;
            child.stdout.off('data', onData);
            child.off('error', reject);
            child.off('exit', exited);
            resolve(stdout);
        };
        const exited = code => reject(new Error('CLI exited with ' + code + ' before ' + marker));
        child.stdout.on('data', onData);
        child.once('error', reject);
        child.once('exit', exited);
    });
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
    await childOutput(child, 'Preview:');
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
    await childOutput(child, 'Preview:');
    const origin = 'http://127.0.0.1:' + port;
    const visible = await fetch(origin + '/');
    assert.equal(visible.status, 200);
    assert.match(await visible.text(), /My package/);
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
    const invalid = await fetch(origin + '//no-such-guide/');
    assert.equal(invalid.status, 404);
    assert.doesNotMatch(await invalid.text(), /href=/);

    await rm(path.join(root, 'dist-docs/404.html'));
    const fallback = await fetch(origin + '/no-such-guide/');
    assert.equal(fallback.status, 404);
    const plain = await fallback.text();
    assert.match(plain, /Page not found/);
    assert.doesNotMatch(plain, /href=/);
    // An editor might create a symlink during local development. Preview
    // must not serve it as a generated file, even when its target exists.
    await symlink(path.join(root, 'dist-docs/index.html'), path.join(root, 'dist-docs/temporary.html'));
    const link = await fetch(origin + '/temporary.html');
    assert.equal(link.status, 404);
    assert.doesNotMatch(await link.text(), /My package/);
    await recordChildCoverage(child);
});

test('historical omissions identify the affected collection in check and live serve', { timeout: 12000 }, async t => {
    const root = await fixture(t);
    for (const directory of ['docs', 'archive']) await mkdir(path.join(root, directory));
    await writeFile(path.join(root, 'docs/index.md'), '# Current docs');
    await writeFile(path.join(root, 'archive/index.md'), '# Archived docs\n\n[Original guide](gone.md)');
    const commit = 'c'.repeat(40);
    const collections = [
        { label: 'Current', source: 'docs', entry: '/' },
        {
            label: 'Archive', source: 'archive', entry: '/old/',
            githubSource: { repository: 'owner/docs', commit }, unavailableLinks: [{ file: 'index.md', href: 'gone.md' }]
        }
    ];
    await writeFile(path.join(root, 'lume.config.mjs'), 'export default ' + JSON.stringify({ collections }));
    const checked = run(root, 'check');
    assert.equal(checked.status, 0, checked.stderr);
    assert.equal(checked.stderr.trim(), `Unavailable source link: Archive index.md → gone.md (${commit})`);

    const child = childCli(t, root, 'serve', '0');
    const stderr = once(child.stderr, 'data');
    const started = await childOutput(child, 'Serve: ');
    const url = /http:\/\/127\.0\.0\.1:\d+\//.exec(started)[0];
    assert.match(String((await stderr)[0]), /Archive index\.md → gone\.md/);
    assert.doesNotMatch(await (await fetch(url)).text(), /not available in this version/);
    assert.match(await (await fetch(url + 'old/')).text(), /not available in this version/);
    await recordChildCoverage(child);
});

test('watch refresh updates the changed dark logo and second CSS file without changing the other theme assets', { timeout: 16000 }, async t => {
    const root = await fixture(t);
    await mkdir(path.join(root, 'docs'));
    await writeFile(path.join(root, 'docs/index.md'), '# Logo and styles');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aRZ8AAAAASUVORK5CYII=', 'base64');
    const beforeDark = Buffer.concat([png, Buffer.from('dark-original')]);
    const afterDark = Buffer.concat([png, Buffer.from('dark-updated')]);
    const first = 'body { color: teal; }';
    const beforeCss = 'a { color: blue; }', afterCss = 'a { color: tomato; }';
    const write = (file, bytes) => writeFile(path.join(root, file), bytes);
    const hash = bytes => createHash('sha256').update(bytes).digest('hex');
    await Promise.all([write('light.png', png), write('dark.png', beforeDark), write('first.css', first), write('second.css', beforeCss)]);
    await write('lume.config.mjs', "export default {theme:{logo:{light:'light.png',dark:'dark.png'},css:['first.css','second.css']}}");
    const port = await freePort();
    const url = 'http://127.0.0.1:' + port + '/';
    const child = childCli(t, root, 'preview', String(port), '--watch');
    await childOutput(child, 'Preview:');
    const initial = await (await fetch(url)).text();
    for (const item of [png,beforeDark,first,beforeCss]) assert.ok(initial.includes(hash(item)));
    const rebuilt = childOutput(child, 'Preview rebuilt:');
    await Promise.all([write('dark.png', afterDark), write('second.css', afterCss)]);
    await rebuilt;
    const latest = await (await fetch(url)).text();
    for (const item of [png,afterDark,first,afterCss]) assert.ok(latest.includes(hash(item)));
    for (const item of [beforeDark,beforeCss]) assert.equal(latest.includes(hash(item)), false);
    assert.deepEqual(Buffer.from(await (await fetch(url+'_lume/custom-'+hash(afterDark)+'.png')).arrayBuffer()), afterDark);
    assert.equal(await (await fetch(url+'_lume/custom-'+hash(afterCss)+'.css')).text(), afterCss);
    await recordChildCoverage(child);
});

test('preview and serve choose port 4173 unless an explicit port is provided', { timeout: 12000 }, async t => {
    const root = await fixture(t);
    await mkdir(path.join(root, 'docs'));
    await writeFile(path.join(root, 'docs/index.md'), '# Explicit default');
    assert.equal(run(root, 'build').status, 0);

    for (const mode of ['preview', 'serve']) {
        const child = childCli(t, root, '--probe-default-port', mode);
        const [bound] = await once(child, 'message', { signal: AbortSignal.timeout(8000) });
        assert.equal(bound.host, '127.0.0.1');
        assert.equal(bound.requestedPort, 4173);

        const response = await new Promise((resolve, reject) => {
            const req = request({
                hostname: bound.host, port: bound.actualPort, path: '/',
                headers: { Host: bound.host + ':' + (mode === 'preview' ? bound.requestedPort : bound.actualPort) }
            }, res => {
                let html = '';
                res.setEncoding('utf8');
                res.on('data', chunk => { html += chunk; });
                res.once('end', () => resolve({ code: res.statusCode, html }));
                res.once('error', reject);
            });
            req.once('error', reject);
            req.end();
        });
        assert.equal(response.code, 200);
        assert.match(response.html, /Explicit default/);
        await recordChildCoverage(child);
        const stopped = once(child, 'close');
        child.kill();
        await stopped;
    }
});

test('a config access failure is not confused with missing config', async t => {
    const root = await fixture(t);
    await mkdir(path.join(root, 'docs'));
    await writeFile(path.join(root, 'docs/index.md'), '# Ready');
    await writeFile(path.join(root, 'lume.config.mjs'), 'export default {}');
    const bad = spawnSync(process.execPath, ['--import', flushSupport, cli, 'check'], {
        cwd: root, encoding: 'utf8', env: { ...process.env, LUME_DOCS_TEST_HOST_FAULT: 'config-denied' }
    });
    refused(bad, /Config denied by host/);
    assert.equal(run(root, 'check').status, 0);
    await absent(path.join(root, 'dist-docs'));
});

test('preview refuses to start if its output resolves elsewhere after validation', async t => {
    const root = await fixture(t);
    await mkdir(path.join(root, 'docs'));
    await writeFile(path.join(root, 'docs/index.md'), '# Ready');
    assert.equal(run(root, 'build').status, 0);
    await mkdir(path.join(root, 'alternate-output'));
    const marker = path.join(root, 'alternate-output', 'control.txt');
    await writeFile(marker, 'keep this directory');
    const port = await freePort();
    const bad = spawnSync(process.execPath, ['--import', flushSupport, cli, 'preview', String(port)], {
        cwd: root, encoding: 'utf8', env: { ...process.env, LUME_DOCS_TEST_HOST_FAULT: 'preview-output-moved' }
    });
    refused(bad, /Invalid build output/);
    assert.equal(await readFile(marker, 'utf8'), 'keep this directory');
});
