import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { lstat, readdir, readFile, writeFile, unlink, symlink } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';

const [project, mount, leaf, source, direction = 'ltr'] = process.argv.slice(2);
const cwd = process.cwd();
const probe = fileURLToPath(new URL('./browser.mjs', import.meta.url));
const { LUME_BASELINE_MODULES, LUME_CANDIDATE_MODULES, LUME_PLAYWRIGHT, LUME_CHROMIUM,
    LUME_AXE, LUME_CAPTURES, LUME_ZOOM_PROFILES } = process.env;
assert.ok(LUME_BASELINE_MODULES && LUME_CANDIDATE_MODULES && LUME_PLAYWRIGHT && LUME_CHROMIUM);
assert.ok(['own', 'ssr', 'node'].includes(project) && mount?.startsWith('/') && mount.endsWith('/'));
assert.ok(['ltr', 'rtl'].includes(direction));
const kind = direction === 'rtl' ? 'rtl' : 'full';
const origin = server => new URL(server.url).origin;
const run = promisify(execFile);
const output = { [mount]: {} };
const fileSize = bytes => [bytes.length, gzipSync(bytes, { level: 6 }).length, brotliCompressSync(bytes, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 4 },
}).length];

async function waitFor(callback) {
    const end = Date.now() + 12000;
    while (Date.now() < end) {
        const value = await callback();
        if (value) return value;
        await sleep(50);
    }
    throw Error('Timed out');
}

async function start(cli, env, command, flags = []) {
    const socket = createServer();
    await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
    const { port } = socket.address();
    await new Promise(resolve => socket.close(resolve));
    const child = spawn(cli, [command, String(port), ...flags], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let logs = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { logs += data; });
    const exited = new Promise(resolve => child.once('exit', resolve));
    const close = () => { child.kill(); return exited; };
    try {
        await waitFor(() => {
            assert.equal(child.exitCode, null, logs);
            return /(?:Preview|Serve): http:/.test(logs);
        });
        return { url: 'http://127.0.0.1:' + port, close };
    } catch (error) {
        await close();
        throw error;
    }
}

async function body(url, status = 200) {
    const response = await fetch(url);
    assert.equal(response.status, status, url);
    return Buffer.from(await response.arrayBuffer());
}

let frozen;
for (const release of ['baseline', 'candidate']) {
    const installed = resolve(release === 'baseline' ? LUME_BASELINE_MODULES : LUME_CANDIDATE_MODULES);
    const cli = resolve(installed, '.bin/lume-docs');
    if (project === 'own') {
        assert.ok((await lstat('node_modules')).isSymbolicLink(), 'Use a disposable consumer with a node_modules symlink');
        await unlink('node_modules');
        await symlink(installed, 'node_modules');
    }
    const env = { ...process.env, LUME_DOCS_BASE: mount, LUME_PROBE_RTL: direction === 'rtl' ? '1' : '' };
    Object.assign(process.env, env);
    const check = await run(cli, ['check', '--all-links'], {env});
    const startBuild = performance.now();
    const build = await run(cli, ['build'], {env});
    const buildMs = Math.round(performance.now() - startBuild);
    const contents = new Map();
    for (const file of (await readdir('dist-docs', { recursive: true, withFileTypes: true })).filter(f => f.isFile())) {
        const path = (file.parentPath + '/' + file.name).slice('dist-docs/'.length);
        contents.set(path, await readFile('dist-docs/' + path));
    }
    if (frozen) {
        assert.deepEqual([...contents.keys()].sort(), [...frozen.keys()].sort());
        assert.deepEqual([...contents.keys()].filter(key => !contents.get(key).equals(frozen.get(key))), ['_lume/site.css']);
    } else frozen = contents;
    const row = {
        check: check.stdout.trim(), build: build.stdout.trim(), buildMs, files: contents.size,
        css: fileSize(contents.get('_lume/site.css')), page: fileSize(contents.get(leaf + 'index.html')),
    };
    output[mount][release] = row;
    const servers = [];
    try {
        const preview = await start(cli, env, 'preview');
        servers.push(preview);
        if (kind === 'full') {
            const request = await start(cli, env, 'serve');
            servers.push(request);
            const resolvePackage = createRequire(resolve(installed, '../package.json')).resolve;
            const { serve } = await import(pathToFileURL(resolvePackage('lume-docs')));
            const { default: config } = await import(pathToFileURL(resolve(cwd, 'lume.config.mjs')));
            const selected = await serve(config, cwd, { port: 0, prerender: ['/' + leaf] });
            servers.push(selected);
            let count = 0;
            for (const [file, bytes] of contents) {
                if (file.startsWith('.')) continue;
                const route = mount + file.split('/').map(encodeURIComponent).join('/').replace(/(^|\/)index\.html$/, '$1');
                for (const server of servers) {
                    const status = file === '404.html' && server !== preview ? 404 : 200;
                    assert.ok((await body(origin(server) + route, status)).equals(bytes), route);
                    count++;
                }
            }
            row.parityResponses = count;
        }
        const receipt = [release, project, mount === '/' ? 'root' : 'sub', kind].join('-');
        const args = [probe, LUME_PLAYWRIGHT, LUME_CHROMIUM, origin(preview) + mount + leaf, receipt];
        if (project === 'ssr' && LUME_AXE) args.push(LUME_AXE, ...(LUME_CAPTURES ? [LUME_CAPTURES] : []));
        const wide = kind === 'full' && mount === '/';
        const zoomProfiles = wide && project === 'ssr' ? LUME_ZOOM_PROFILES ?? '' : '';
        const { stdout } = await run(process.execPath, args, {
            env: { ...env, LUME_WIDE: wide ? '1' : '', LUME_ZOOM_PROFILES: zoomProfiles }, timeout: 120000,
        });
        for (const line of stdout.trim().split('\n')) console.log(line);

        if (source && kind === 'full') {
            const watch = await start(cli, env, 'preview', ['--watch']);
            servers.push(watch);
            const route = origin(watch) + mount + leaf;
            const file = await readFile(source);
            const marker = 'Unique table focus watch marker.';
            assert.deepEqual(await body(origin(watch) + mount + '_lume/site.css'), contents.get('_lume/site.css'));
            assert.ok(!(await body(route)).includes(marker));
            try {
                const editStart = performance.now();
                await writeFile(source, Buffer.concat([file, Buffer.from('\n\n' + marker + '\n')]));
                await waitFor(async () => (await body(route)).includes(marker));
                row.watchMs = Math.round(performance.now() - editStart);
            } finally {
                await writeFile(source, file);
            }
            await waitFor(async () => !(await body(route)).includes(marker));
            row.watchRestored = true;
        }
    } finally {
        await Promise.all(servers.map(server => server.close()));
    }
}
console.log(JSON.stringify({ project, kind, parity: output }));
