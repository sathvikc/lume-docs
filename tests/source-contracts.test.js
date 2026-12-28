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

test('check explains which site and collection settings belong where', async t => {
    const root = await project(t);
    await mkdir(path.join(root, 'old'));
    await writeFile(path.join(root, 'old/index.md'), '# Old version');
    const collections = [
        { label: 'Current', source: 'docs', entry: '/docs/' },
        { label: 'Old', source: 'old', entry: '/old/' }
    ];
    const cases = [
        [{ base: 'project' }, /Base must be/],
        [{ title: ' ' }, /Title must be nonempty/],
        [{ outDir: 'output/site' }, /direct child/],
        [{ frontmatter: 'yes' }, /frontmatter must be true or false/],
        [{ entry: '/missing' }, /entry must be a directory-style/],
        [{ redirects: [] }, /redirects must be an object/],
        [{ unavailableLinks: {} }, /unavailableLinks must be an explicit array/],
        [{ theme: ['dark'] }, /theme must be an object/],
        [{ theme: { brand: '' } }, /brand must be nonempty/],
        [{ theme: { announcement: 3 } }, /theme.announcement must be text/],
        [{ siteUrl: 'https://example.com:abc' }, /siteUrl must be an absolute HTTP/],
        [{ collections, entry: '/missing/' }, /Site entry must be a collection entry/],
        [{ collections: [collections[0], { ...collections[1], legacySpa: true }] }, /legacySpa belongs in the site config/]
    ];
    for (const [config, error] of cases) await assert.rejects(check(config, root), error);
    assert.equal((await check({ collections, entry: '/old/' }, root)).pages, 2);
    assert.equal((await check({ siteUrl: 'https://example.com', sitemap: true }, root)).pages, 1);
});

test('frontmatter and GitHub provenance fail narrowly, without changing plain Markdown', async t => {
    const root = await project(t);
    const page = path.join(root, 'docs/index.md');
    for (const [value, error] of [
        ['- not a map', /expected a YAML mapping/],
        ['layout: home\nhero: not-a-map', /hero must be a mapping/],
        ['layout: home\nhero:\n  tagline: 1', /hero.tagline must be nonempty text/]
    ]) {
        await writeFile(page, '---\n' + value + '\n---\n\n# Real title');
        await assert.rejects(check({ frontmatter: true }, root), error);
        assert.equal((await check({}, root)).pages, 1);
    }
    const { readFrontmatter } = await import('../src/frontmatter.js');
    const fields = [];
    assert.equal(readFrontmatter('---\n---\n# No metadata', 'index.md', keys => fields.push(...keys)).body, '# No metadata');
    assert.deepEqual(fields, []);
    await writeFile(page, '# Real title\n\n[Old section](missing.md)');
    const githubSource = { repository: 'owner/docs', commit: 'a'.repeat(40) };
    const unavailable = { file: 'index.md', href: 'missing.md' };
    await assert.rejects(check({ githubSource, unavailableLinks: [unavailable, unavailable] }, root), /Duplicate unavailable link/);
    assert.equal((await check({ githubSource, unavailableLinks: [unavailable] }, root)).unavailableLinks.length, 1);
});

test('authors are told when the home page or a configured navigation file is missing', async t => {
    const root = await project(t);
    const file = path.join(root, 'docs/index.md');
    await rm(file);
    await writeFile(path.join(root, 'docs/guide.md'), '# Guide');
    await assert.rejects(check({}, root), /Add index.md or README.md at the source root/);
    await writeFile(file, '# Home');
    await assert.rejects(check({
        navigation: [{ title: 'Docs', pages: [{ file: 'index.md' }, { file: 'guide.md' }, { file: 'missing.md' }] }]
    }, root), /Navigation includes unavailable Markdown files/);
    assert.equal((await check({}, root)).pages, 2);
});

test('directory labels and invalid old bookmarks are handled without guessing', async t => {
    const root = await project(t);
    await mkdir(path.join(root, 'docs/_'));
    await writeFile(path.join(root, 'docs/_/index.md'), '# Tooling');
    const navigation = [{ title: 'Docs', directory: '.' }];
    const { normalizeConfig } = await import('../src/index.js');
    const normalized = await normalizeConfig({ navigation }, root);
    assert.ok(JSON.stringify(normalized.navigation).includes('"title":"_"'));
    await assert.rejects(check({ redirects: { '/old/': '/#%ZZ' } }, root), /Invalid redirect fragment/);
    assert.equal((await check({ navigation, redirects: { '/old/': '/_/'} }, root)).pages, 2);
});

test('an enabled search page must remain inside its own collection', async t => {
    const root = await project(t);
    await mkdir(path.join(root, 'old'));
    await writeFile(path.join(root, 'old/index.md'), '# Old version');
    const docs = { label: 'Current', source: 'docs', entry: '/', search: true };
    const old = { label: 'Old', source: 'old', entry: '/_search/' };
    await assert.rejects(check({ collections: [docs, old] }, root), /Search route outside collection/);
    assert.equal((await check({ collections: [docs, { ...old, entry: '/old/' }] }, root)).pages, 2);
});

test('safe route resolution does not reload an unchanged legacy bookmark and bounds large route tables', async () => {
    const { legacyDestination, prepareLegacySpa } = await import('../src/legacy-spa.js');
    const location = { pathname: '/docs/', search: '', hash: '#run' };
    assert.equal(legacyDestination(location, '/', [['/docs/', '/docs/']], []), null);
    assert.equal(legacyDestination({ ...location, search: '?_r=docs' }, '/', [['/docs/', '/docs/']], []), '/docs/#run');
    const config = { legacySpa: true, base: '/' };
    const ordinary = new Map([['/', {}], ['/docs/', {}]]);
    assert.match(prepareLegacySpa(config, ordinary, [], () => {}).script, /"\/docs\//);
    const oversized = new Map([['/', {}], ...Array.from({ length: 2500 }, (_, i) => ['/guide-' + i + '-section-' + 'x'.repeat(230) + '/', {}])]);
    assert.throws(() => prepareLegacySpa(config, oversized, [], () => {}), /legacySpa exceeds 1 MiB/);
});

test('a missing heading title falls back to its filename rather than emitting a blank title', async t => {
    const root = await project(t);
    const { build } = await import('../src/index.js');
    const { readFile } = await import('node:fs/promises');
    await writeFile(path.join(root, 'docs/Guide.md'), '#\n\nSome text');
    await build({}, root);
    const html = await readFile(path.join(root, 'dist-docs/Guide/index.html'), 'utf8');
    assert.match(html, /<title>Guide \| Documentation<\/title>/);
    assert.match(html, /<h1>Guide<\/h1>/);
});

test('an unfinished disclosure stays plain and cannot hide the rest of the page', async t => {
    const root = await project(t);
    const { build } = await import('../src/index.js');
    const { readFile } = await import('node:fs/promises');
    const file = path.join(root, 'docs/index.md');
    const read = () => readFile(path.join(root, 'dist-docs/index.html'), 'utf8');
    const source = '# Home\n\n<details>\n<summary>More</summary>\n\nKeep this paragraph.\n';
    await writeFile(file, source);
    await build({}, root);
    assert.doesNotMatch(await read(), /<details>/);
    assert.match(await read(), /Keep this paragraph\./);
    await writeFile(file, source + '\n</details>\n');
    await build({}, root);
    assert.match(await read(), /<details>\s*<summary>More<\/summary>/);
});

test('an invalid snippet name and an ordinary code comment get different treatment', async t => {
    const root = await project(t);
    await writeFile(path.join(root, 'example.js'), '// This comment is not a region.\n//#region example\nconst x = 1;\n//#endregion\n');
    await assert.rejects(check({ snippets: { 'not valid': 'example.js' } }, root), /Invalid snippet name: not valid/);
    assert.equal((await check({ snippets: { sample: { file: 'example.js', region: 'example' } } }, root)).pages, 1);
});

test('a collection can add more than one CSS file without a site-wide stylesheet', async t => {
    const root = await project(t);
    const { build } = await import('../src/index.js');
    const { readFile } = await import('node:fs/promises');
    await mkdir(path.join(root, 'old'));
    await writeFile(path.join(root, 'old/index.md'), '# Old version');
    await writeFile(path.join(root, 'one.css'), 'body { color: tomato; }');
    await writeFile(path.join(root, 'two.css'), 'a { color: teal; }');
    const collections = [
        { label: 'Current', source: 'docs', entry: '/' },
        { label: 'Old', source: 'old', entry: '/old/', theme: { css: ['one.css', 'two.css'] } }
    ];
    await build({ collections }, root);
    const html = await readFile(path.join(root, 'dist-docs/old/index.html'), 'utf8');
    const sheetPaths = [...html.matchAll(/href="\/(?:_lume\/)custom-([^"]+\.css)"/g)].map(match => match[1]);
    assert.equal(sheetPaths.length, 2);
    assert.equal(await readFile(path.join(root, 'dist-docs/_lume/custom-' + sheetPaths[0]), 'utf8'), 'body { color: tomato; }');
    assert.equal(await readFile(path.join(root, 'dist-docs/_lume/custom-' + sheetPaths[1]), 'utf8'), 'a { color: teal; }');
    assert.doesNotMatch(await readFile(path.join(root, 'dist-docs/index.html'), 'utf8'), /custom-/);
});

test('page link callback errors name the page, even when the callback throws a string', async t => {
    const root = await project(t);
    await assert.rejects(check({ theme: { pageLinks() { throw 'Author link configuration failed'; } } }, root),
        /theme.pageLinks failed for index.md \(\/\): Author link configuration failed/);
    assert.equal((await check({ theme: { pageLinks: () => [] } }, root)).pages, 1);
});

test('invalid filenames on the exact pinned GitHub ref get a migration error', async t => {
    const root = await project(t);
    const commit = 'b'.repeat(40);
    const githubSource = { repository: 'owner/docs', commit };
    const page = path.join(root, 'docs/index.md');
    await writeFile(page, '# Home\n\n[Folder name](https://github.com/owner/docs/blob/' + commit + '/Old%20Guide.md)');
    await assert.rejects(check({ githubSource }, root), /invalid pinned source path or fragment/);
    await writeFile(page, '# Home\n\n[Guide](https://github.com/owner/docs/blob/' + commit + '/Guide.md)');
    await writeFile(path.join(root, 'docs/Guide.md'), '# Guide');
    assert.equal((await check({ githubSource }, root)).pages, 2);
});

test('nested disclosures preserve all prose without nesting unsupported raw tags', async t => {
    const root = await project(t);
    const { build } = await import('../src/index.js');
    const { readFile } = await import('node:fs/promises');
    const source = [
        '# Home', '', '<details>', '<summary>Outer disclosure</summary>', '', 'Outer prose.',
        '', '<details>', '<summary>Inner disclosure</summary>', '', 'Inner prose.',
        '', '</details>', '', '</details>', '', 'Trailing prose.'
    ].join('\n');
    await writeFile(path.join(root, 'docs/index.md'), source);
    await build({}, root);
    const html = await readFile(path.join(root, 'dist-docs/index.html'), 'utf8');
    assert.equal((html.match(/<details>/g) ?? []).length, 1);
    assert.match(html, /<summary>Inner disclosure<\/summary>/);
    for (const prose of ['Outer prose.', 'Inner prose.', 'Trailing prose.']) assert.ok(html.includes(prose), prose);
});
