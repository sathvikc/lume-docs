// Exercise an upstream Markdown link and a separately authored copy of a generated permalink.
import assert from 'node:assert/strict';
import {execFileSync, spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp, mkdir, readFile, realpath, rm, writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';

const [scratch, upstream, baseline, candidate] = process.argv.slice(2).map(file => resolve(file));
const {chromium} = await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const book = 'https://github.com/rust-lang-ja/book-ja';
const revision = '5092e5395bf32a65b277c3b1cc1a81ba288c7d46';
const tree = '46fc158244cbe6af0fe6e98bf1dec1d4f21c7dd8';
const chapter = 'src/ch15-01-box.md';
const git = (...args) => execFileSync('git', ['-C', upstream, ...args]);
assert.equal(git('rev-parse', revision + '^{tree}').toString().trim(), tree);
const pins = {
    [chapter]: '06496a37a3d3c15a402f3cdb3f8259caee64c485',
    'LICENSE-MIT': '26d5dccd989dab1bd0931a298678573bf7ec7643',
    'LICENSE-APACHE': '3a391344f2f79d997ee0b02a1d671bc5b2bb5064'
};
const sources = {};
for (const [file, sha] of Object.entries(pins)) {
    const bytes = git('show', revision + ':' + file);
    assert.equal(createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex'), sha);
    sources[file] = bytes;
}
const lines = sources[chapter].toString().split('\n');
const originalLink = lines[58];
const originalLabel = originalLink.slice(1, originalLink.indexOf(']('));
const heading = lines[132];
const slug = heading.slice(4);
assert.ok(originalLink.includes('](#' + slug + ')'));
const id = 'user-content-' + slug;
const permalink = '#' + encodeURIComponent(id);
const credit = '[Upstream source](' + book + '/blob/' + revision + '/' + chapter + '#L59) · '
    + ['LICENSE-MIT', 'LICENSE-APACHE'].map(file => '[' + file + '](' + book + '/blob/' + revision + '/' + file + ')').join(' · ');
const copy = '\n\n[Controlled copy of the emitted outline permalink](box.md' + permalink + ')\n';
const samePageCopy = '\n\n[Controlled same-page copy](' + permalink + ')\n';
const invalid = '\n\n[Missing fragment](box.md#user-content-missing)\n';
const index = '# Entry\n\n' + credit + '\n';
const source = '# Chapter excerpt\n\n' + originalLink + '\n\n'
    + 'Scroll spacer.\n\n'.repeat(45) + heading + '\n\n' + 'Scroll spacer.\n\n'.repeat(45);
const browser = await chromium.launch({executablePath: process.env.CHROMIUM, args: ['--no-sandbox']});
const context = await browser.newContext({javaScriptEnabled: false});
await context.route(/.*/, route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
const run = (cli, cwd, ...args) => {
    const result = spawnSync(cli, args, {cwd, encoding: 'utf8', timeout: 15000});
    assert.ifError(result.error);
    return {status: result.status, text: (result.stdout + result.stderr).trim()};
};
function checked(cli, cwd, ...args) {
    const result = run(cli, cwd, ...args);
    assert.equal(result.status, 0, result.text);
    return result;
}
async function waitFor(predicate) {
    const until = Date.now() + 15000;
    while (!await predicate()) {
        assert.ok(Date.now() < until, 'Timed out waiting for preview');
        await sleep(35);
    }
}
async function cliServer(cli, root, command, watch = false) {
    const socket = createServer();
    await new Promise((ok, fail) => socket.once('error', fail).listen(0, '127.0.0.1', ok));
    const {port} = socket.address();
    await new Promise(ok => socket.close(ok));
    const child = spawn(cli, [command, String(port), ...(watch ? ['--watch'] : [])], {cwd: root});
    let log = '';
    child.stdout.on('data', data => {log += data;});
    child.stderr.on('data', data => {log += data;});
    const origin = 'http://127.0.0.1:' + port;
    const close = async () => {
        if (child.exitCode !== null || child.signalCode !== null) return;
        const exit = new Promise(ok => child.once('exit', ok));
        child.kill();
        await exit;
    };
    try {
        await waitFor(() => {
            assert.equal(child.exitCode, null, log);
            return log.includes(origin);
        });
        return {origin, close, log: () => log};
    } catch (error) {
        await close();
        throw error;
    }
}
async function atHeading(page, url) {
    await page.waitForURL(url);
    const target = page.locator('h3:target');
    await target.waitFor();
    assert.equal(await target.getAttribute('id'), id);
    const viewport = page.viewportSize();
    await waitFor(async () => {
        const box = await target.boundingBox();
        return box && box.y + box.height > 0 && box.y < viewport.height;
    });
}
async function browserCheck(origin, base, copied) {
    const page = await context.newPage();
    const entry = origin + base;
    const target = entry + 'box/' + permalink;
    try {
        await page.goto(entry + 'box/');
        const outline = page.locator('aside a[href$="' + permalink + '"]');
        assert.equal(await outline.getAttribute('href'), permalink);
        const rawLink = page.getByRole('link', {name: originalLabel, exact: true});
        assert.equal(await rawLink.getAttribute('href'), base + 'box/' + permalink);
        await rawLink.click();
        await atHeading(page, target);
        await page.goto('about:blank');
        await page.goto(target);
        await atHeading(page, target);
        if (copied) {
            await page.goto(entry + 'box/');
            const samePage = page.getByRole('link', {name: 'Controlled same-page copy'});
            assert.equal(await samePage.getAttribute('href'), base + 'box/' + permalink);
            await samePage.click();
            await atHeading(page, target);
            await page.goto(entry);
            const link = page.getByRole('link', {name: 'Controlled copy of the emitted outline permalink'});
            assert.equal(await link.getAttribute('href'), base + 'box/' + permalink);
            await link.click();
            await atHeading(page, target);
        }
        return {sourceClick: true, directFragment: true, samePageCopyClick: copied, crossPageCopyClick: copied};
    } finally {
        await page.close();
    }
}
async function delivery(makeServer, root, base, copied) {
    const server = await makeServer();
    try {
        for (const [route, html] of [['', 'index.html'], ['box/', 'box/index.html']]) {
            const url = server.origin + base + route;
            const get = await fetch(url);
            assert.equal(get.status, 200);
            assert.deepEqual(Buffer.from(await get.arrayBuffer()), await readFile(join(root, 'dist-docs', html)));
            const head = await fetch(url, {method: 'HEAD'});
            assert.equal(head.status, 200);
            assert.match(head.headers.get('content-type'), /^text\/html/);
        }
        return await browserCheck(server.origin, base, copied);
    } finally {
        await server.close();
    }
}
async function watchCheck(cli, root, base, fixed) {
    const path = join(root, 'docs/index.md');
    const out = join(root, 'dist-docs/index.html');
    await writeFile(path, index);
    const original = await readFile(out);
    const server = await cliServer(cli, root, 'preview', true);
    const url = server.origin + base;
    const rebuilds = () => server.log().split('Preview rebuilt:').length - 1;
    const expectOutput = async bytes => {
        assert.deepEqual(await readFile(out), bytes);
        const response = await fetch(url);
        assert.equal(response.status, 200);
        const served = await response.text();
        const refresh = /<script data-lume-preview-refresh>[\s\S]*?<\/script>\n/;
        assert.match(served, refresh);
        assert.equal(served.replace(refresh, ''), bytes.toString());
        return served;
    };
    try {
        const initialResponse = await expectOutput(original);
        const initialBuild = rebuilds();
        await writeFile(path, index + copy);
        if (fixed) {
            await waitFor(() => rebuilds() > initialBuild);
            const latest = await readFile(out);
            assert.notDeepEqual(latest, original);
            const lastGood = await expectOutput(latest);
            await writeFile(path, index + copy + invalid);
            await waitFor(() => server.log().includes('user-content-missing'));
            assert.equal(await expectOutput(latest), lastGood);
        } else {
            await waitFor(() => server.log().includes('heading fragment not found'));
            assert.equal(await expectOutput(original), initialResponse);
        }
        const count = rebuilds();
        await writeFile(path, index);
        await waitFor(() => rebuilds() > count);
        await expectOutput(original);
        return {copyAccepted: fixed, failedEditRetained: true, exactRestoration: true};
    } finally {
        await server.close();
    }
}

const results = [];
try {
    for (const [cli, fixed] of [[baseline, false], [candidate, true]]) {
        if (!cli) continue;
        const pkg = new URL('../package.json', pathToFileURL(await realpath(cli)));
        const {version} = JSON.parse(await readFile(pkg, 'utf8'));
        const {serve} = await import(new URL('./src/index.js', pkg));
        for (const base of ['/', '/project/']) {
            const root = await mkdtemp(join(scratch, 'heading-permalink-'));
            try {
                await mkdir(join(root, 'docs'));
                for (const file of ['LICENSE-MIT', 'LICENSE-APACHE']) await writeFile(join(root, file), sources[file]);
                const config = {base, title: 'Heading permalink study', source: 'docs', lang: 'ja'};
                await writeFile(join(root, 'lume.config.mjs'), 'export default ' + JSON.stringify(config));
                await writeFile(join(root, 'docs/box.md'), source);
                await writeFile(join(root, 'docs/index.md'), index);
                const row = {version, base, original: {}, controlledCopy: {}, missing: {}};
                for (const args of [['check'], ['check', '--all-links'], ['build']]) checked(cli, root, ...args);
                row.original.static = await delivery(() => cliServer(cli, root, 'preview'), root, base, false);
                if (!fixed) {
                    row.original.ssr = await delivery(() => cliServer(cli, root, 'serve'), root, base, false);
                    row.original.prerender = await delivery(async () => {
                        const server = await serve(config, root, {port: 0, prerender: ['/box/']});
                        return {origin: server.url.slice(0, -base.length), close: server.close};
                    }, root, base, false);
                }
                await writeFile(join(root, 'docs/index.md'), index + copy);
                await writeFile(join(root, 'docs/box.md'), source + samePageCopy);
                if (fixed) {
                    for (const args of [['check'], ['check', '--all-links'], ['build']]) checked(cli, root, ...args);
                    row.controlledCopy.static = await delivery(() => cliServer(cli, root, 'preview'), root, base, true);
                    row.controlledCopy.ssr = await delivery(() => cliServer(cli, root, 'serve'), root, base, true);
                    row.controlledCopy.prerender = await delivery(async () => {
                        const server = await serve(config, root, {port: 0, prerender: ['/box/']});
                        return {origin: server.url.slice(0, -base.length), close: server.close};
                    }, root, base, true);
                } else {
                    for (const args of [['check'], ['check', '--all-links'], ['build'], ['serve']]) {
                        const result = run(cli, root, ...args);
                        assert.equal(result.status, 1, result.text);
                        assert.match(result.text, /heading fragment not found in target page/);
                        row.controlledCopy[args.join(' ')] = result;
                    }
                    await assert.rejects(serve(config, root, {port: 0, prerender: ['/box/']}), /heading fragment not found/);
                    row.controlledCopy.prerenderRejected = true;
                }
                await writeFile(join(root, 'docs/index.md'), index + copy + invalid);
                for (const args of [['check'], ['check', '--all-links']]) {
                    const result = run(cli, root, ...args);
                    assert.equal(result.status, 1, result.text);
                    if (fixed || args.includes('--all-links')) assert.match(result.text, /user-content-missing/);
                    row.missing[args.join(' ')] = result;
                }
                await writeFile(join(root, 'docs/index.md'), index);
                await writeFile(join(root, 'docs/box.md'), source);
                checked(cli, root, 'build');
                row.watch = await watchCheck(cli, root, base, fixed);
                results.push(row);
            } finally {
                await rm(root, {recursive: true, force: true});
            }
        }
    }
    console.log(JSON.stringify({revision, tree, pins, permalink, node: process.version, browser: browser.version(), results}, null, 2));
} finally {
    await browser.close();
}
