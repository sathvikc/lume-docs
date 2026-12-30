import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
const temp = await mkdtemp(path.join(tmpdir(), 'lume-docs-package-'));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const exec = (command, args, cwd = temp) => execFileSync(command, args, { cwd, encoding: 'utf8' });
try {
    // Release preparation may retain the same archive that this consumer test installs.
    const archiveDir = process.env.LUME_DOCS_PACK_DESTINATION? path.resolve(process.env.LUME_DOCS_PACK_DESTINATION) : temp;
    await mkdir(archiveDir, {recursive: true});
    const [pack] = JSON.parse(exec(npm, ['pack', '--json', '--ignore-scripts', '--pack-destination', archiveDir], repo));
    assert.match(pack.version, /^0\.\d+\.\d+$/);
    const paths = new Set(pack.files.map(file => file.path));
    for (const file of ['src/index.js', 'src/index.d.ts', 'src/cli.js', 'src/copy-code.js', 'README.md', 'LICENSE']) assert(paths.has(file), file);
    for (const file of paths) {
        assert(!/^(?:\.github|benchmark|coverage|docs\/design|evidence|scripts|tests|site)\//.test(file), 'Private development file in npm archive: ' + file);
    }
    await writeFile(path.join(temp, 'package.json'), '{"name":"lume-docs-consumer","version":"0.0.0","private":true}\n');
    exec(npm, ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--no-package-lock', path.join(archiveDir, pack.filename)]);
    const installed = path.join(temp, 'node_modules', 'lume-docs');
    const { defaultMessages, serve } = await import(pathToFileURL(path.join(installed, 'src/index.js')));
    for (const ext of ['mjs', 'mts']) {
        for (const name of ['positive', 'negative']) {
            await cp(path.join(repo, 'examples', 'config-types', name + '.' + ext), path.join(temp, name + '.' + ext));
        }
    }
    await writeFile(path.join(temp, 'dictionary.mts'),
        'import type { MessageKey } from "lume-docs";\nconst keys: Record<MessageKey, string> = ' + JSON.stringify(defaultMessages) + ';\nvoid keys;\n');
    for (const [module, resolution] of [['NodeNext', 'NodeNext'], ['ESNext', 'Bundler']]) {
        exec(process.execPath, [
            path.join(repo, 'node_modules/typescript/bin/tsc'), '--strict', '--target', 'ES2022',
            '--exactOptionalPropertyTypes', '--allowJs', '--checkJs', '--noEmit',
            '--module', module, '--moduleResolution', resolution,
            'positive.mts', 'negative.mts', 'positive.mjs', 'negative.mjs', 'dictionary.mts'
        ]);
    }
    console.log('Packed declarations: strict JS and TS pass in NodeNext and Bundler');
    const cli = path.join(installed, 'src/cli.js');
    assert.equal(exec(process.execPath, [cli, '--version']).trim(), pack.version);
    // Use the installed command, not the repository's source or a local symlink.
    exec(npm, ['exec', '--offline', '--', 'lume-docs', 'init']);
    await writeFile(path.join(temp, 'docs/index.md'), '# Fresh package\n\n[Guide](guide.md#start)\n');
    await writeFile(path.join(temp, 'docs/guide.md'), '# Guide\n\n## Start\n\nSome prose to find.\n\n- Example list.\n  ## Packed section\n  packedspecificprose.\n');
    for (const base of ['/', '/project/']) {
        const config = { base, search: 'body', theme: { copyCode: true } };
        await writeFile(path.join(temp, 'lume.config.mjs'), 'export default ' + JSON.stringify(config));
        assert.match(exec(process.execPath, [cli, 'check']), /2 pages/);
        assert.match(exec(process.execPath, [cli, 'build']), /2 pages/);
        const packedSearch = await readFile(path.join(temp, 'dist-docs/_search/index.html'), 'utf8');
        assert.match(packedSearch, /data-body="\[&quot;packedspecificprose\.&quot;\]"><a href="[^"]*\/guide\/#user-content-packed-section">/);
        const server = await serve(config, temp, { port: 0 });
        try {
            for (const [route, file] of [
                ['', 'index.html'], ['guide/', 'guide/index.html'], ['_search/', '_search/index.html'],
                ['_lume/search-body.js', '_lume/search-body.js'], ['_lume/lume.global.js', '_lume/lume.global.js']
            ]) {
                const url = server.url + route;
                const expected = await readFile(path.join(temp, 'dist-docs', file));
                const response = await fetch(url);
                assert.equal(response.status, 200);
                assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
                assert.deepEqual(Buffer.from(await response.arrayBuffer()), expected);
                const head = await fetch(url, { method: 'HEAD' });
                assert.equal(head.status, 200);
                assert.equal((await head.arrayBuffer()).byteLength, 0);
            }
            assert.equal((await fetch(server.url + 'missing/')).status, 404);
        } finally {
            await server.close();
        }
        console.log(`Packed CLI and API: ${base} check/build/serve and matching reading, search and JS asset bytes`);
    }
    console.log(`Packed ${pack.version}: ${pack.entryCount} files, ${pack.size} bytes compressed, ${pack.unpackedSize} bytes unpacked`);
} finally {
    await rm(temp, { recursive: true, force: true });
}
