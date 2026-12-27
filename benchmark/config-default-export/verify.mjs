import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, symlink, unlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const [source, parent, oldBin, newBin] = process.argv.slice(2).map(value => path.resolve(value));
const work = await mkdtemp(path.join(parent, 'verify-'));
const prepare = new URL('../package-onboarding/prepare.mjs', import.meta.url);
const old = '0.44.2', fixed = '0.44.3';
const bins = { [old]: oldBin, [fixed]: newBin };
const results = { node: process.version, commands: [], sites: [], boundaries: [] };
const message = 'lume.config.mjs must use a default export. Add `export default config` or `export default { ... }`.\n';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const config = cwd => path.join(cwd, 'lume.config.mjs');
const out = cwd => path.join(cwd, 'dist-docs');
const read = (dir, file) => readFile(path.join(dir, file), 'utf8');

function command(cwd, version, args, options = {}) {
    const result = spawnSync(bins[version], args, { cwd, encoding: 'utf8', timeout: 15000, ...options });
    assert.ifError(result.error);
    const { status, stdout, stderr } = result;
    const receipt = { project: path.basename(cwd), version, args, status, stdout, stderr };
    results.commands.push(receipt);
    return receipt;
}

async function hashes(dir) {
    const entries = await readdir(dir, { recursive: true, withFileTypes: true });
    const files = entries.filter(entry => entry.isFile())
        .map(entry => path.relative(dir, path.join(entry.parentPath, entry.name))).sort();
    return Object.fromEntries(await Promise.all(files.map(async file => [file, sha(await readFile(path.join(dir, file)))])));
}

async function freePort() {
    const socket = createServer().listen(0, '127.0.0.1');
    await once(socket, 'listening');
    const { port } = socket.address();
    socket.close();
    await once(socket, 'close');
    return port;
}

async function until(predicate) {
    for (let attempt = 0; attempt < 240; attempt++) {
        if (predicate()) return;
        await delay(50);
    }
    assert.fail('Timed out waiting for CLI output');
}

async function live(cwd, version, args, route, check) {
    const port = await freePort();
    const fullArgs = [args[0], String(port), ...args.slice(1)];
    const child = spawn(bins[version], fullArgs, { cwd });
    const closed = once(child, 'close');
    let stdout = '', stderr = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
    try {
        await until(() => /^(Preview|Serve): http:/m.test(stdout) || child.exitCode !== null);
        assert.equal(child.exitCode, null, stderr);
        const url = 'http://127.0.0.1:' + port;
        const response = await fetch(url + route);
        const body = await response.text();
        assert.equal(response.status, 200, stderr);
        const evidence = await check({ body, url, stdout: () => stdout, stderr: () => stderr });
        results.commands.push({ project: path.basename(cwd), version, args: fullArgs, stdout, stderr,
            http: { route, status: response.status, sha256: sha(body), ...evidence } });
    } finally {
        child.kill();
        await closed;
    }
}

function page(html) {
    return {
        title: /<title>([^<]+)/.exec(html)?.[1],
        css: /href="([^"]*\/_lume\/site\.css)"/.exec(html)?.[1],
    };
}

async function adopt(label, base) {
    const cwd = path.join(work, label);
    await mkdir(cwd);
    assert.equal(command(cwd, old, ['init']).status, 0);
    const prepared = spawnSync(process.execPath, [prepare.pathname, source, cwd, base, 'linked'], { encoding: 'utf8' });
    assert.equal(prepared.status, 0, prepared.stderr);
    // Make the license link explicit in the input so it also resolves with defaults.
    const readme = path.join(cwd, 'docs/README.md');
    const text = await readFile(readme, 'utf8');
    assert.equal(text.split('](LICENSE)').length, 2);
    await writeFile(readme, text.replace('](LICENSE)', '](https://github.com/sathvikc/copilot-cost-analyzer/blob/1a5ca8d024fe32b2098083c2f29260f34a2a287f/LICENSE)'));
    const valid = await readFile(config(cwd), 'utf8');
    return { cwd, valid, named: valid.replace(/^export default /, 'export const config = '), prepared: JSON.parse(prepared.stdout) };
}

for (const version of [old, fixed]) {
    assert.equal(command(work, version, ['--version']).stdout.trim(), version);
    assert.match(command(work, version, ['--help']).stdout, /^Usage:/);
    assert.match(command(work, version, []).stdout, /^Usage:/);
}

const broken = await adopt('named-export', '/copilot-cost-analyzer/');
await writeFile(config(broken.cwd), broken.named);
for (const args of [['check'], ['check', '--all-links'], ['build']]) {
    const receipt = command(broken.cwd, old, args);
    assert.equal(receipt.status, 0, receipt.stderr);
    assert.match(receipt.stdout, /2 pages, 7 assets/);
}
const oldFiles = await hashes(out(broken.cwd));
const fallback = page(await read(out(broken.cwd), 'index.html'));
assert.deepEqual(fallback, { title: 'Copilot Cost Analyzer | Documentation', css: '/_lume/site.css' });
assert.ok(!('_search/index.html' in oldFiles));
for (const args of [['preview'], ['preview', '--watch'], ['serve']]) {
    await live(broken.cwd, old, args, '/', async ({ body, url }) => {
        assert.deepEqual(page(body), fallback);
        const projectResponse = await fetch(url + '/copilot-cost-analyzer/');
        assert.equal(projectResponse.status, 404);
        return { ...fallback, projectStatus: projectResponse.status };
    });
}

const trap = path.join(work, 'trap-listen.mjs');
await writeFile(trap, "import {Server} from 'node:net';\nServer.prototype.listen = () => { throw Error('Unexpected listener'); };\n");
const env = { ...process.env, NODE_OPTIONS: '--import=' + pathToFileURL(trap).href };
const forms = [
    ['check'], ['check', '--all-links'], ['build'], ['preview'], ['preview', '4175'],
    ['preview', '--watch'], ['preview', '4175', '--watch'], ['preview', '--watch', '4175'],
    ['serve'], ['serve', '4175'],
];
const fresh = await adopt('fresh-named-export', '/copilot-cost-analyzer/');
await writeFile(config(fresh.cwd), fresh.named);
for (const { cwd } of [broken, fresh]) {
    const before = await hashes(cwd);
    const entries = (await readdir(cwd)).sort();
    for (const args of forms) {
        const result = command(cwd, fixed, args, { env });
        assert.equal(result.status, 1);
        assert.equal(result.stdout, '');
        assert.equal(result.stderr, message);
        assert.deepEqual((await readdir(cwd)).sort(), entries);
        assert.deepEqual(await hashes(cwd), before);
    }
}
assert.deepEqual(await hashes(out(broken.cwd)), oldFiles);
results.sites.push({ fixture: 'named-export', fallback, baselineFiles: oldFiles,
    freshOutputAbsent: !(await readdir(fresh.cwd)).includes('dist-docs'), existingOutputPreserved: true });

for (const [label, base] of [['root', '/'], ['sub', '/copilot-cost-analyzer/']]) {
    const { cwd, valid, named, prepared } = await adopt(label, base);
    const built = {};
    for (const version of [old, fixed]) {
        // Exercise a documented default with an extra author field and named export.
        await writeFile(config(cwd), named + 'config.extraAuthorField = true;\nexport default config;\n');
        for (const args of [['check'], ['check', '--all-links'], ['build']]) {
            const result = command(cwd, version, args);
            assert.equal(result.status, 0, result.stderr);
            assert.match(result.stdout, /2 pages, 8 assets/);
        }
        built[version] = await hashes(out(cwd));
        const expected = page(await read(out(cwd), 'index.html'));
        assert.deepEqual(expected, { title: 'Copilot Cost Analyzer | Copilot Cost Analyzer', css: base + '_lume/site.css' });
        assert.ok('_search/index.html' in built[version]);
        for (const mode of ['preview', 'serve']) {
            await live(cwd, version, [mode], base, async ({ body, url }) => {
                assert.deepEqual(page(body), expected);
                assert.equal(sha(body), built[version]['index.html']);
                const search = await fetch(url + base + '_search/');
                assert.equal(search.status, 200);
                assert.equal(sha(await search.text()), built[version]['_search/index.html']);
                return { ...expected, searchStatus: search.status };
            });
        }
    }
    assert.deepEqual(built[fixed], built[old]);
    await writeFile(config(cwd), valid);
    assert.equal(command(cwd, fixed, ['build']).status, 0);
    assert.deepEqual(await hashes(out(cwd)), built[fixed]);
    results.sites.push({ fixture: 'valid-default', prepared, files: built });
    if (label === 'sub') {
        await live(cwd, fixed, ['preview', '--watch'], base, async ({ url, stdout, stderr }) => {
            await writeFile(config(cwd), named);
            await until(() => stderr().includes('Configuration changed. Restart preview to apply it.'));
            const after = await fetch(url + base);
            assert.equal(after.status, 200);
            assert.deepEqual(page(await after.text()), { title: 'Copilot Cost Analyzer | Copilot Cost Analyzer', css: base + '_lume/site.css' });
            assert.equal(stdout().split('Preview rebuilt:').length, 2);
            assert.deepEqual(await hashes(out(cwd)), built[fixed]);
            return { oldConfigStillServed: true };
        });
        assert.equal(command(cwd, fixed, ['preview', '4175', '--watch'], { env }).stderr, message);
    }
}

const cwd = path.join(work, 'boundaries');
await mkdir(cwd);
assert.equal(command(cwd, fixed, ['init']).status, 0);
assert.match(await read(cwd, 'lume.config.mjs'), /export default config/);
assert.equal(command(cwd, fixed, ['check']).status, 0);
await unlink(config(cwd));
let defaults;
for (const version of [old, fixed]) {
    for (const variant of ['absent', 'undefined']) {
        if (variant === 'undefined') await writeFile(config(cwd), 'export default undefined;\n');
        assert.equal(command(cwd, version, ['check']).status, 0);
        assert.equal(command(cwd, version, ['build']).status, 0);
        const files = await hashes(out(cwd));
        defaults ??= files;
        assert.deepEqual(files, defaults);
        if (variant === 'undefined') await unlink(config(cwd));
    }
}
const failures = [
    ['empty module', '', /must use a default export/],
    ['syntax error', 'export default {', /Unexpected end of input/],
    ['evaluation error', 'throw Error("configuration setup failed");', /^configuration setup failed\n$/],
    ['missing import', 'import "./missing-dependency.mjs"; export default {};', /Cannot find module.*missing-dependency\.mjs/],
    ['broken symlink', null, /Cannot find module.*lume\.config\.mjs/],
];
for (const [name, contents, pattern] of failures) {
    if (contents === null) await symlink('missing-config.mjs', config(cwd));
    else await writeFile(config(cwd), contents);
    const result = command(cwd, fixed, ['check']);
    assert.equal(result.status, 1);
    assert.match(result.stderr, pattern);
    if (name !== 'empty module') assert.notEqual(result.stderr, message);
    results.boundaries.push(name);
    await unlink(config(cwd));
}
await writeFile(path.join(cwd, 'shared-config.mjs'), 'export default {title:"Linked config"};');
await symlink('shared-config.mjs', config(cwd));
assert.equal(command(cwd, fixed, ['build']).status, 0);
assert.match((await read(out(cwd), 'index.html')), /\| Linked config<\/title>/);
await unlink(config(cwd));
await writeFile(config(cwd), 'throw Error("config must stay unloaded");');
for (const args of [['inspect'], ['inspect', '--json'], ['inspect', 'docs'], ['inspect', '--json', 'docs']]) {
    assert.equal(command(cwd, fixed, args).status, 0);
}
assert.equal(command(cwd, fixed, ['init']).stderr, 'Already exists: lume.config.mjs\n');
assert.equal(await read(cwd, 'lume.config.mjs'), 'throw Error("config must stay unloaded");');
for (const version of [old, fixed]) {
    const api = new URL('src/index.js', pathToFileURL(path.join(path.dirname(bins[version]), '../lume-docs/')));
    const { check, build, serve } = await import(api.href);
    const raw = { title: 'Programmatic config', extraAuthorField: true };
    assert.equal((await check(raw, cwd)).pages, 1);
    assert.equal((await build(raw, cwd)).pages, 1);
    const run = await serve(raw, cwd, { port: await freePort() });
    try {
        const response = await fetch(run.url);
        assert.equal(response.status, 200);
        assert.match(await response.text(), /\| Programmatic config<\/title>/);
    } finally {
        await run.close();
    }
}
results.boundaries.push('absent and explicit undefined byte parity', 'valid symlink', 'inspect and init do not import config', 'programmatic check, build, and serve');
console.log(JSON.stringify(results, null, 2).replaceAll(work + '/', '<project>/'));
