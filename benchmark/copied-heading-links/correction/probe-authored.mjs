import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {chromium} from './probe/node_modules/playwright-core/index.mjs';

const here = import.meta.dirname;
const cli = Object.fromEntries(['previous', 'candidate'].map(name => [name, join(here, name, 'node_modules/.bin/lume-docs')]));
const browser = await chromium.launch({executablePath: '/usr/bin/chromium', args: ['--no-sandbox']});
const context = await browser.newContext({javaScriptEnabled: false});
const results = [];
const authored = '# Entry\n\n## Footnote label\n\n[Source](#footnote-label)\n';
const footnote = 'Note[^n].\n\n[^n]: Footnote.\n';
const raw = '<section data-footnotes>\n<h2 id="footnote-label">Counterfeit</h2>\n</section>\n';
const copied = fragment => '\n[Copied outline](' + fragment + ')\n';

try {
    for (const mode of ['safe', 'github']) for (const base of ['/', '/project/']) {
        const root = join(here, 'authored-' + mode + '-' + (base === '/' ? 'root' : 'subpath'));
        const config = {headingIds: mode, base};
        const configFile = join(root, 'lume.config.mjs');
        const doc = join(root, 'docs/index.md');
        const output = join(root, 'dist-docs/index.html');
        await mkdir(join(root, 'docs'), {recursive: true});
        const setConfig = options => writeFile(configFile, 'export default ' + JSON.stringify(options));
        const run = (variant, args, expected = 0) => {
            const got = spawnSync(cli[variant], args, {cwd: root, encoding: 'utf8', timeout: 15000});
            assert.ifError(got.error);
            const message = (got.stdout + got.stderr).trim();
            assert.equal(got.status, expected, message);
            return message;
        };
        await setConfig(config);
        await writeFile(doc, authored);
        run('previous', ['build']);
        const original = await readFile(output, 'utf8');
        const fragment = original.match(/<a href="(#[^"]+)">Footnote label<\/a>/)?.[1];
        assert.equal(fragment, mode === 'safe' ? '#user-content-footnote-label' : '#footnote-label');
        const originalSha256 = createHash('sha256').update(original).digest('hex');

        await writeFile(doc, authored + copied(fragment));
        const prior = run('previous', ['check'], mode === 'safe' ? 1 : 0);
        if (mode === 'safe') assert.match(prior, /index\.md:7:1: #user-content-footnote-label \(heading fragment not found/);
        for (const args of [['check'], ['check', '--all-links'], ['build']]) run('candidate', args);
        const fixed = await readFile(output);
        const socket = createServer();
        socket.listen(0, '127.0.0.1');
        await once(socket, 'listening');
        const port = socket.address().port;
        await new Promise(resolve => socket.close(resolve));
        const server = spawn(cli.candidate, ['preview', String(port)], {cwd: root, stdio: ['ignore', 'pipe', 'inherit']});
        const exit = once(server, 'exit');
        let origin;
        try {
            for await (const data of server.stdout) {
                origin = data.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
                if (origin) break;
            }
            assert.ok(origin);
            const url = origin + base;
            const get = await fetch(url);
            assert.equal(get.status, 200);
            assert.deepEqual(Buffer.from(await get.arrayBuffer()), fixed);
            const head = await fetch(url, {method: 'HEAD'});
            assert.equal(head.status, 200);
            assert.match(head.headers.get('content-type'), /^text\/html/);
            const page = await context.newPage();
            const atHeading = async () => {
                await page.waitForURL(url + fragment);
                const target = page.locator('h2:target');
                assert.equal(await target.getAttribute('id'), fragment.slice(1));
                assert.equal(await target.textContent(), 'Footnote label');
                assert.ok(await target.isVisible());
            };
            await page.goto(url + fragment);
            await atHeading();
            await page.goto(url);
            const copy = page.getByRole('link', {name: 'Copied outline', exact: true});
            assert.equal(await copy.getAttribute('href'), base + fragment);
            await copy.click();
            await atHeading();
            await page.close();
        } finally {
            server.kill();
            await exit;
        }

        const failures = {};
        for (const [name, text, pattern] of [
            ['generatedOnly', '# Entry\n\n' + footnote + copied('#user-content-footnote-label'), /heading fragment not found/],
            ['rawCounterfeit', '# Entry\n\n' + raw + copied('#user-content-footnote-label'), /heading fragment not found/],
            ['duplicate', authored + '\n' + footnote, /Duplicate ID/],
            ['malformed', authored + copied(fragment + '%ZZ'), /invalid path or fragment encoding/]
        ]) {
            await writeFile(doc, text);
            failures[name] = run('candidate', ['check'], 1);
            assert.match(failures[name], pattern);
        }
        await writeFile(doc, authored);
        for (const aliases of [{old: 'footnote-label'}, {'footnote-label': 'entry'}]) {
            await setConfig({...config, headingAliases: {'index.md': aliases}});
            assert.match(run('candidate', ['check'], 1), /headingAliases/);
        }

        await setConfig(config);
        const collisionHeading = '## User content footnote label';
        await writeFile(doc, authored + '\n' + collisionHeading + '\n' + copied('#user-content-footnote-label'));
        run('candidate', ['build']);
        const collision = mode === 'safe' ? '#user-content-user-content-footnote-label' : '#user-content-footnote-label';
        assert.ok((await readFile(output, 'utf8')).includes('<a href="' + base + collision + '">Copied outline</a>'));
        results.push({mode, base, fragment, originalSha256, prior,
            correctedSha256: createHash('sha256').update(fixed).digest('hex'),
            cli: ['check', 'check --all-links', 'build'], http: ['GET body', 'HEAD status and MIME'],
            native: ['direct navigation', 'copied link click'], failures, aliasReservation: true, collision});
    }
    console.log(JSON.stringify({node: process.version, browser: browser.version(), results}, null, 2));
} finally {
    await browser.close();
}
