import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { check } from '../src/index.js';
import { inspectSource } from '../src/inspect.js';

async function project(t) {
    const root = await mkdtemp(path.join(tmpdir(), 'lume-docs-inputs-'));
    t.after(() => rm(root, { force: true, recursive: true }));
    await mkdir(path.join(root, 'docs'));
    await writeFile(path.join(root, 'docs/index.md'), '# Good page\n\nA valid Markdown page.');
    return root;
}

test('downloads admit stageable UTF-8 files and report invalid container, directory, size and encoding', async t => {
    const root = await project(t);
    await mkdir(path.join(root, 'public'));
    await writeFile(path.join(root, 'exact.txt'), 'é'.repeat(1024 * 1024));
    await writeFile(path.join(root, 'big.txt'), 'x'.repeat(2 * 1024 * 1024 + 1));
    await writeFile(path.join(root, 'nul.txt'), Uint8Array.of(65, 0, 66));
    await writeFile(path.join(root, 'encoding.txt'), Uint8Array.of(65, 0xff));
    for (const [downloads, message] of [
        ['exact.txt', /downloads must list/],
        [['public'], /must be a regular file/],
        [['big.txt'], /exceeds 2 MiB/],
        [['nul.txt'], /not UTF-8 text of at most 2 MiB/],
        [['encoding.txt'], /not UTF-8 text: encoding.txt/]
    ]) {
        await assert.rejects(check({ downloads }, root), message);
    }
    assert.equal((await check({ downloads: ['exact.txt'] }, root)).pages, 1);
});

test('inspect reports an unreadable source path and skips filesystem special entries', { skip: process.platform === 'win32' }, async t => {
    const root = await project(t);
    await writeFile(path.join(root, 'not-directory'), 'ordinary file');
    await assert.rejects(inspectSource('not-directory', root), /Source must be a directory/);
    await assert.rejects(inspectSource('not-directory/child', root), { code: 'ENOTDIR' });
    execFileSync('mkfifo', [path.join(root, 'docs/not-a-page.md')]);
    const result = await inspectSource('docs', root);
    assert.deepEqual(result.ignored, { hidden: 0, special: 1 });
    assert.deepEqual(result.files.map(file => file.path), ['index.md']);
});

test('check gives specific guidance for malformed groups while a neighboring config works', async t => {
    const root = await project(t);
    const page = { file: 'index.md' };
    const group = { title: 'Intro', pages: [page] };
    assert.equal((await check({ navigation: [group] }, root)).pages, 1);
    const cyclic = { title: 'Loop', pages: [] };
    cyclic.pages.push(cyclic);
    let deep = group;
    for (let i = 0; i < 8; i++) deep = { title: 'Group', pages: [deep] };
    for (const [options, reason] of [
        [{ navigation: [] }, /requires nonempty sections/],
        [{ navigation: [cyclic] }, /Cyclic navigation group/],
        [{ navigation: [deep] }, /at most eight levels/],
        [{ navigation: [{ title: 'Intro', pages: [{ ...page, headingAliases: {} }] }] }, /belongs in the source configuration/],
        [{ navigation: [{ ...group, open: 'yes' }] }, /Invalid navigation section/],
        [{ headingIds: 'arbitrary' }, /headingIds must be safe or github/]
    ]) await assert.rejects(check(options, root), reason);
});
