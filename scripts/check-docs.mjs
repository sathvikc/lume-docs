import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build, check } from '../src/index.js';

const packageInfo = JSON.parse(await readFile('package.json', 'utf8'));
const lock = JSON.parse(await readFile('package-lock.json', 'utf8'));
assert.match(packageInfo.version, /^0\.\d+\.\d+$/, 'Stay on a 0.x version');
assert.equal(lock.version, packageInfo.version);
assert.equal(lock.packages[''].version, packageInfo.version);
const notes = await readFile('content/release-notes.md', 'utf8');
const versions = Array.from(notes.matchAll(/^## (0\.\d+\.\d+)(?: \(development\))?$/gm), match => match[1]);
assert.equal(versions[0], packageInfo.version, 'The newest notes must match the package version');
assert.equal(new Set(versions).size, versions.length, 'Release notes cannot repeat a version');
const temp = await mkdtemp(path.join(tmpdir(), 'lume-docs-self-check-'));
try {
    const config = (await import('../lume.config.mjs')).default;
    for (const file of ['content', 'site']) await cp(file, path.join(temp, file), { recursive: true });
    await mkdir(path.join(temp, 'vendor'), { recursive: true });
    await cp('vendor/lume-js', path.join(temp, 'vendor/lume-js'), { recursive: true });
    for (const base of ['/', '/lume-docs/']) {
        const current = { ...config, base };
        const checked = await check(current, temp);
        const built = await build(current, temp);
        assert.equal(checked.pages, built.pages);
        console.log(`${base}: checked and built ${built.pages} pages, ${built.assets} assets`);
    }
} finally {
    await rm(temp, { recursive: true, force: true });
}
