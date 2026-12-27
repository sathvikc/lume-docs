import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, readFile, readdir, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { build, serve } from 'lume-docs';
import config from './lume.config.mjs';

const [, , pinnedSource, playwright, executablePath] = process.argv;
const { chromium } = await import(playwright);
const cli = 'node_modules/lume-docs/src/cli.js';
const directory = 'docs/helm';
const index = join(directory, 'index.md');
const changed = join(directory, 'helm_install.md');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const original = await readFile(changed, 'utf8');
const names = (await readdir(pinnedSource)).filter(name => name.endsWith('.md')).sort();
assert.equal(names.length, 59);
const sameSources = async () => {
    for (const name of names) {
        assert.deepEqual(await readFile(join(directory, name)), await readFile(join(pinnedSource, name)), name);
    }
};
const run = (script, args = [], error) => {
    const start = performance.now();
    const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 15000 });
    assert.ifError(result.error);
    if (error) {
        assert.equal(result.status, 1, result.stderr);
        assert.match(result.stderr, error);
    } else {
        assert.equal(result.status, 0, result.stderr);
    }
    return Math.round(performance.now() - start);
};
const prepare = error => run('prepare.mjs', [], error);
const waitFor = async (test, description) => {
    const end = performance.now() + 15000;
    while (performance.now() < end) {
        const value = await test();
        if (value) return value;
        await sleep(50);
    }
    throw new Error('Timed out waiting for ' + description);
};

async function startCLI(command, flags = []) {
    const socket = createServer();
    await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
    const { port } = socket.address();
    await new Promise(resolve => socket.close(resolve));
    const args = [cli, command, String(port), ...flags];
    const start = performance.now();
    const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let log = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { log += data; });
    const close = async () => {
        if (child.exitCode !== null) return;
        const exited = new Promise(resolve => child.once('exit', resolve));
        child.kill();
        await exited;
    };
    try {
        await waitFor(() => {
            assert.equal(child.exitCode, null, log);
            return /(?:Preview|Serve): http:\/\/127\.0\.0\.1:/.test(log);
        }, args.join(' '));
        return { url: 'http://127.0.0.1:' + port, ms: Math.round(performance.now() - start), close, log: () => log };
    } catch (error) {
        await close();
        throw error;
    }
}

await sameSources();
const prepareMs = prepare();
const baseline = await readFile(index, 'utf8');
const mtime = (await lstat(index, { bigint: true })).mtimeNs;
prepare();
assert.equal((await lstat(index, { bigint: true })).mtimeNs, mtime);
assert.equal(await readFile(index, 'utf8'), baseline);
await writeFile(index, 'Handwritten landing\n');
prepare(/Refusing to replace unowned/);
assert.equal(await readFile(index, 'utf8'), 'Handwritten landing\n');
await rm(index);
await symlink('helm.md', index);
prepare(/Refusing to replace/);
await rm(index);
prepare();
assert.equal(await readFile(index, 'utf8'), baseline);
await rename(changed, changed + '.hold');
await symlink('helm.md', changed);
prepare(/Expected a regular/);
assert.equal(await readFile(index, 'utf8'), baseline);
await rm(changed);
await rename(changed + '.hold', changed);
const malformed = original.replace('title: helm install', 'title: [malformed');
await writeFile(changed, malformed);
prepare(/unsupported or duplicate/);
assert.equal(await readFile(index, 'utf8'), baseline);
await writeFile(changed, original);
const htmlInjection = original.replace('title: helm install', 'title: helm install <script>throw Error()</script>');
await writeFile(changed, htmlInjection);
prepare(/unsupported or duplicate/);
assert.equal(await readFile(index, 'utf8'), baseline);
await writeFile(changed, original);

for (const unsupported of ['index.mdx', '_category_.json']) {
    const copy = join(directory, unsupported);
    await writeFile(copy, await readFile(join(pinnedSource, unsupported)), { flag: 'wx' });
    try {
        run(cli, ['check'], /Unsupported content file: helm\//);
    } finally {
        await rm(copy);
    }
}

const checkMs = run(cli, ['check', '--all-links']);
const buildMs = run(cli, ['build']);
const base = config.base.slice(0, -1);
const landing = base + '/helm/';
const install = landing + 'helm_install/';
const search = landing + '_search/';
const routes = [landing, search, ...names.map(name => landing + name.slice(0, -3) + '/')];
const browser = await chromium.launch({ executablePath, headless: true });
const servers = [];
try {
    const preview = await startCLI('preview');
    servers.push(preview);
    const requestTime = await startCLI('serve');
    servers.push(requestTime);
    const startup = performance.now();
    const selected = await serve(config, await realpath('.'), { port: 0, prerender: ['/helm/'] });
    const selectedMs = Math.round(performance.now() - startup);
    servers.push(selected);
    const origins = [preview.url, requestTime.url, new URL(selected.url).origin];
    for (const route of routes) {
        const file = 'dist-docs' + route.slice(base.length) + 'index.html';
        const expected = await readFile(file);
        for (const origin of origins) {
            const response = await fetch(origin + route);
            assert.equal(response.status, 200, route);
            assert.deepEqual(Buffer.from(await response.arrayBuffer()), expected, route);
        }
    }
    for (const origin of origins) {
        const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 375, height: 812 } });
        const page = await context.newPage();
        await page.goto(origin + landing);
        assert.equal(await page.locator('article h1').textContent(), 'Helm Commands');
        assert.equal(await page.locator('article li a').count(), 59);
        assert.equal(await page.locator('script').count(), 0);
        await page.keyboard.press('Tab');
        assert.equal(await page.locator(':focus').getAttribute('class'), 'skip');
        const skipTarget = await page.locator(':focus').getAttribute('href');
        await page.keyboard.press('Enter');
        await page.waitForURL(origin + landing + skipTarget);
        const command = page.locator('article a[href="' + install + '"]');
        for (let i = 0; i < 100 && !await command.evaluate(el => el === document.activeElement); i++) {
            await page.keyboard.press('Tab');
        }
        assert.equal(await command.evaluate(el => el === document.activeElement), true);
        await page.keyboard.press('Enter');
        await page.waitForURL(origin + install);
        assert.equal(await page.locator('article h1').textContent(), 'helm install');
        assert.equal(await page.locator('article #synopsis').count(), 1);
        assert.equal(await page.locator('article a[href="' + landing + 'helm/"]').count(), 1);
        await page.goto(origin + search);
        assert.equal(await page.locator('#search-query').isVisible(), false);
        assert.equal(await page.locator('#search-results a[href="' + install + '#synopsis"]').isVisible(), true);
        await context.close();

        const js = await browser.newPage();
        const errors = [];
        js.on('pageerror', error => errors.push(error.message));
        await js.goto(origin + search);
        const query = js.locator('#search-query');
        await query.fill('chart archive');
        const result = js.locator('#search-results a[href="' + install + '#synopsis"]');
        await result.waitFor();
        assert.equal(await js.locator('#search-results li:not([hidden])').count() > 0, true);
        assert.equal(await js.locator('#search-results li[hidden]').count() > 0, true);
        await result.click();
        await js.waitForURL(origin + install + '#synopsis');
        assert.deepEqual(errors, []);
        await js.close();
    }

    const watcher = await startCLI('preview', ['--watch']);
    servers.push(watcher);
    const watchPage = await browser.newPage();
    const url = watcher.url + landing;
    await watchPage.goto(url);
    const installedLabel = watchPage.locator('article a[href="' + install + '"]');
    const initial = (await fetch(url, { method: 'HEAD' })).headers.get('x-lume-preview-revision');
    assert.ok(initial);
    const editedStart = performance.now();
    await writeFile(changed, original.replace('title: helm install', 'title: helm install preview'));
    prepare();
    await waitFor(async () => await installedLabel.textContent() === 'helm install preview', 'watch refresh');
    const watchMs = Math.round(performance.now() - editedStart);
    const validIndex = await readFile(index);
    const beforeBad = await readFile('dist-docs/helm/index.html');
    const good = (await fetch(url, { method: 'HEAD' })).headers.get('x-lume-preview-revision');
    assert.notEqual(initial, good);
    await writeFile(changed, malformed);
    prepare(/unsupported or duplicate/);
    assert.deepEqual(await readFile(index), validIndex);
    await waitFor(() => watcher.log().includes('Preview rebuild failed'), 'invalid watched rebuild');
    assert.deepEqual(await readFile('dist-docs/helm/index.html'), beforeBad);
    assert.equal((await fetch(url, { method: 'HEAD' })).headers.get('x-lume-preview-revision'), good);
    assert.equal(await installedLabel.textContent(), 'helm install preview');
    const repairStart = performance.now();
    await writeFile(changed, original);
    prepare();
    await waitFor(async () => await installedLabel.textContent() === 'helm install', 'watch recovery');
    const repairMs = Math.round(performance.now() - repairStart);
    assert.equal(await readFile(index, 'utf8'), baseline);
    await sameSources();

    const bodyBytes = (await lstat('dist-docs/helm/_search/index.html')).size;
    await build({ ...config, search: true, outDir: 'dist-title-search' }, await realpath('.'));
    const titleBytes = (await lstat('dist-title-search/helm/_search/index.html')).size;
    console.log(JSON.stringify({
        base: config.base, httpRoutesPerMode: routes.length, browserModes: origins.length,
        prepareMs, checkMs, buildMs, previewMs: preview.ms, serveMs: requestTime.ms, selectedMs, watchMs, repairMs,
        indexSha256: digest(baseline), indexBytes: Buffer.byteLength(baseline),
        landingBytes: (await lstat('dist-docs/helm/index.html')).size, bodyBytes, titleBytes
    }));
} finally {
    await browser.close();
    for (const server of servers.reverse()) await server.close();
}
