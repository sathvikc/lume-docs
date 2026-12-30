// Read only the named, licensed upstream sources. No external content is committed.
// Run against a fresh installed package using LUME_INSTALLED_CLI=/absolute/.../src/cli.js.
import assert from 'node:assert/strict';
import {execFileSync, spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp, mkdir, readFile, writeFile, rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import {visit} from 'unist-util-visit';

const cli = process.env.LUME_INSTALLED_CLI || fileURLToPath(new URL('../../src/cli.js', import.meta.url));
console.log('Lume Docs', execFileSync(process.execPath, [cli, '--version'], {encoding: 'utf8'}).trim());
const source = {
    mkdocs: {
        repo: 'mkdocs/mkdocs', ref: '2862536793b3c67d9d83c33e0dd6d50a791928f8',
        license: ['LICENSE', '7bb507395f28850a9b99d7f50c0deb356111960a'],
        config: ['mkdocs.yml', '7246e14865cecc94607d0b88654dd6466dd34c8d'],
        pages: [
            ['getting-started.md', '490b95d9cc2bf7bd00c4d6ac10861234b7874021', 'Getting Started with MkDocs'],
            ['user-guide/writing-your-docs.md', '8327b10782d35206deb902ffd0f2be9848991e78', 'Writing your docs'],
            ['user-guide/deploying-your-docs.md', '8224cb9ae007ba352435dc319f5a62579552a6f0', 'Deploying your docs']
        ]
    },
    docusaurus: {
        repo: 'facebook/docusaurus', ref: 'b16da5fee040d9bf62e1daedd79f1031c0a6690d',
        license: ['LICENSE-docs', 'a6d7fd364bcc113164fb923e4eb53ae6fd75cae4'],
        codeLicense: ['LICENSE', 'b96dcb0480a0b0be0727976e5202a1e7b23edc3f'],
        config: ['website/sidebars.ts', '57e1bd47eef413e18034fed098013f9bd376fee6'],
        pages: [
            ['markdown-features-admonitions.mdx', '802f60a98b17c389ab075fe16892debe7b46539a'],
            ['markdown-features-react.mdx', '13522ba98a193cabff1ebc4509ba1908c21ddc8b']
        ]
    }
};
const parser = unified().use(remarkParse).use(remarkGfm);
async function pinned(spec, file, sha) {
    const bytes = process.env.LUME_UPSTREAM_ROOT
        ? await readFile(path.join(process.env.LUME_UPSTREAM_ROOT, spec.repo, file))
        : execFileSync('curl', ['-fsSL', '--max-time', '60', `https://raw.githubusercontent.com/${spec.repo}/${spec.ref}/${file}`], {maxBuffer: 1024 * 1024});
    assert.equal(createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'), sha, file);
    return bytes.toString('utf8');
}
const route = file => `/${file.replace(/\.md$/, '')}/`;
async function put(root, file, content) {
    const dst = path.join(root, file);
    await mkdir(path.dirname(dst), {recursive: true});
    await writeFile(dst, content);
}
function run(root, command, failure) {
    const r = spawnSync(process.execPath, [cli, command], {cwd: root, encoding: 'utf8', timeout: 30000});
    assert.ifError(r.error);
    if (failure) {
        assert.equal(r.status, 1, r.stderr);
        assert.match(r.stderr, failure);
        return r.stderr.trim();
    }
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
}
function inspect(root){
    const r=spawnSync(process.execPath,[cli,'inspect','--json'],{cwd:root,encoding:'utf8',timeout:30000});
    assert.ifError(r.error);assert.equal(r.status,0,r.stderr);
    return JSON.parse(r.stdout);
}
const findingCount=(report,code)=>report.files.flatMap(file=>file.findings).filter(f=>f.code===code).length;
async function config(root, settings) {
    await put(root, 'lume.config.mjs', `export default ${JSON.stringify(settings)};\n`);
}
const nav = [{title: 'Getting Started', pages: [{file: source.mkdocs.pages[0][0]}]},
    {title: 'User Guide', pages: [{title: 'Writing and publishing', pages: source.mkdocs.pages.slice(1).map(([file]) => ({file}))}]}];
const settings = base => ({title: 'External docs test', source: 'docs', base, frontmatter: true, headingIds: 'github', search: true, navigation: nav, entry: route(source.mkdocs.pages[0][0])});
// Actual pages are only partially migrated. Out-of-scope docs remain links to
// their public upstream site. Six local screenshots become explicit source
// links; we do not copy third-party graphics or enable remote images.
function adaptMkdocs(file, text) {
    const edits = [], stats = {local: 0, outbound: 0, screenshots: 0};
    const tree = parser.parse(text);
    function target(url) {
        const resolved = new URL(url, `https://www.mkdocs.org/${file}`);
        assert.equal(resolved.origin, 'https://www.mkdocs.org');
        const p = resolved.pathname.slice(1);
        assert.ok(!p.includes('..'));
        if (source.mkdocs.pages.some(([f]) => f === p)) {
            stats.local++;
            return route(p) + resolved.hash;
        }
        stats.outbound++;
        if (/\.(png|ico)$/i.test(p)) return `https://github.com/${source.mkdocs.repo}/blob/${source.mkdocs.ref}/docs/${p}`;
        return `https://www.mkdocs.org/${p.replace(/(?:README|index)\.md$/, '').replace(/\.md$/, '/')}${resolved.hash}`;
    }
    visit(tree, ['link', 'definition', 'image'], node => {
        const {url, position} = node;
        if (!url || url.startsWith('#') || /^[a-z][a-z\d+.-]*:/i.test(url)) return;
        const {start, end} = position;
        if (node.type === 'image') {
            const replacement = target(url);
            stats.outbound--; stats.screenshots++;
            edits.push({start: start.offset, end: end.offset, text: `[${node.alt.replace(/[\[\]\\]/g, '\\$&')} (upstream screenshot)](${replacement})`});
            return;
        }
        const at = text.slice(start.offset, end.offset).lastIndexOf(url);
        assert.ok(at >= 0, 'destination position');
        edits.push({start: start.offset + at, end: start.offset + at + url.length, text: target(url)});
    });
    for (const e of edits.sort((a, b) => b.start - a.start)) text = text.slice(0, e.start) + e.text + text.slice(e.end);
    let code = 0;
    visit(tree, 'code', () => {code++;});
    return {text, stats, code};
}
async function freePort() {
    const server = createServer();
    await new Promise((resolve, reject) => {server.once('error', reject); server.listen(0, '127.0.0.1', resolve);});
    const port = server.address().port;
    await new Promise(resolve => server.close(resolve));
    return port;
}
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function watchedPreview(root, base, original) {
    const port = await freePort();
    const child = spawn(process.execPath, [cli, 'preview', String(port), '--watch'], {cwd: root, stdio: ['ignore', 'pipe', 'pipe']});
    let logs = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', data => {logs += data.toString();});
    const url = `http://127.0.0.1:${port}${base.slice(0, -1)}${route(source.mkdocs.pages[0][0])}`;
    async function get() {
        try {const res = await fetch(url, {signal: AbortSignal.timeout(1000)}); return res.ok ? await res.text() : '';} catch {return '';}
    }
    async function waitFor(predicate) {
        const until = Date.now() + 15000;
        while (Date.now() < until) {
            if (child.exitCode !== null) throw Error(`preview exited: ${logs}`);
            const value = await get();
            if (predicate(value)) return value;
            await delay(75);
        }
        throw Error(`preview timed out: ${logs}`);
    }
    const file = `docs/${source.mkdocs.pages[0][0]}`;
    try {
        const first = await waitFor(text => text.includes('<h1>Getting Started with MkDocs</h1>'));
        await put(root, file, original + '\n\nA preview validation marker.\n\n[bad](missing-page.md)\n');
        await waitFor(text => text === first && logs.includes('missing-page.md'));
        await put(root, file, original + '\n\nA preview validation marker.\n');
        await waitFor(text => text.includes('A preview validation marker.') && text !== first);
        console.log('watched preview', base, 'initial HTTP, invalid edit retained old HTML, valid edit rebuilt');
    } finally {
        child.kill();
        if (child.exitCode === null && child.signalCode === null) await new Promise(resolve => child.once('exit', resolve));
        await put(root, file, original);
    }
}

const root = await mkdtemp(path.join(os.tmpdir(), 'lume-format-layouts-'));
try {
    const mk = source.mkdocs, doc = source.docusaurus;
    assert.match(await pinned(mk, ...mk.license), /Redistribution and use in source and binary forms/);
    const mkConfig = await pinned(mk, ...mk.config);
    assert.match(mkConfig, /\nnav:/); assert.match(mkConfig, /\nmarkdown_extensions:/); assert.match(mkConfig, /\nplugins:/); assert.match(mkConfig, /\n      nav_file: README\.md/);
    assert.match(await pinned(doc, ...doc.license), /Attribution 4\.0 International/);
    assert.match(await pinned(doc, ...doc.codeLicense), /MIT License/);
    const docConfig = await pinned(doc, ...doc.config);
    assert.match(docConfig, /type: 'category'/); assert.match(docConfig, /type: 'generated-index'/);
    console.log('Pinned two upstream configs and three licenses; no third-party config executed.');

    const mkRoot = path.join(root, 'mkdocs');
    const adapted = [];
    for (const [file, sha, title] of mk.pages) {
        const text = await pinned(mk, `docs/${file}`, sha);
        await put(mkRoot, `docs/${file}`, text);
        adapted.push({file, title, original: text, ...adaptMkdocs(file, text)});
    }
    let rawInventory,adaptedInventory;
    for (const base of ['/', '/test/']) {
        await config(mkRoot, settings(base));
        for (const {file, original} of adapted) await put(mkRoot, `docs/${file}`, original);
        const raw=inspect(mkRoot);
        assert.equal(raw.counts.markdown,3);assert.equal(raw.counts['unscanned-markdown'],0);
        assert.equal(findingCount(raw,'missing-source-reference'),29);
        if(rawInventory)assert.deepEqual(raw,rawInventory);else rawInventory=raw;
        for(const {file,original} of adapted)assert.equal(await readFile(path.join(mkRoot,'docs',file),'utf8'),original);
        console.log('raw MkDocs inventory',base,raw.counts,'file-like target findings',findingCount(raw,'missing-source-reference'));
        console.log('unadapted MkDocs', base, run(mkRoot, 'check', /Broken or unsafe URL/));
        for (const {file, text} of adapted) await put(mkRoot, `docs/${file}`, text);
        const after=inspect(mkRoot);
        assert.equal(after.counts.markdown,3);assert.equal(findingCount(after,'missing-source-reference'),0);
        if(adaptedInventory)assert.deepEqual(after,adaptedInventory);else adaptedInventory=after;
        for(const {file,text} of adapted)assert.equal(await readFile(path.join(mkRoot,'docs',file),'utf8'),text);
        console.log('adapted MkDocs inventory',base,after.counts,'file-like target findings',findingCount(after,'missing-source-reference'));
        run(mkRoot, 'check'); run(mkRoot, 'build');
        const manifest = JSON.parse(await readFile(path.join(mkRoot, 'dist-docs/manifest.json'), 'utf8'));
        assert.equal(manifest.length, 3);
        let headings = 0, blocks = 0;
        for (const {file, title, code} of adapted) {
            const r = route(file), p = manifest.find(x => x.route === r);
            assert.equal(p.title, title); headings += p.headings.length; blocks += code;
            const html = await readFile(path.join(mkRoot, 'dist-docs', r.slice(1), 'index.html'), 'utf8');
            assert.ok(html.includes(`<h1>${title}</h1>`));
            assert.equal((html.match(/<pre tabindex="0">/g) || []).length, code);
            assert.ok(html.includes('aria-current="page"'));
            assert.ok(html.includes(`href="${base.slice(0, -1)}/getting-started/"`));
            assert.doesNotMatch(html, /<script\b|<img\b/);
            if (file === mk.pages[2][0]) assert.ok(html.includes(`href="${base.slice(0, -1)}/user-guide/writing-your-docs/#internal-links"`));
        }
        const counts = adapted.reduce((sum, a) => ({local: sum.local+a.stats.local, outbound: sum.outbound+a.stats.outbound, screenshots: sum.screenshots+a.stats.screenshots}), {local: 0, outbound: 0, screenshots: 0});
        console.log('adapted MkDocs', base, {pages: manifest.length, headings, codeBlocks: blocks, ...counts});
        await watchedPreview(mkRoot, base, adapted[0].text);
    }

    for (const [file, sha] of doc.pages) {
        const content = await pinned(doc, `website/docs/guides/markdown-features/${file}`, sha);
        const project = path.join(root, file);
        await put(project, 'docs/index.md', '# Home\n');
        await put(project, `docs/${file}`, content);
        for (const base of ['/', '/test/']) {
            await config(project, {base});
            const report=inspect(project);assert.equal(report.counts['unsupported-document'],1);
            assert.deepEqual(report.files.find(x=>x.path===file),{path:file,kind:'unsupported-document',findings:[]});
            assert.equal(await readFile(path.join(project,'docs',file),'utf8'),content);
            console.log('Docusaurus inventory',base,file,'unsupported-document, not parsed');
            console.log('actual Docusaurus', base, run(project, 'check', new RegExp(`Unsupported content file: ${file.replace('.', '\\.')}($|\\n)`)));
        }
    }

    // Original tiny fixtures, not copied upstream content. Deliberate limits:
    // extensions cannot silently execute or fall back to malformed Markdown.
    const tiny = path.join(root, 'synthetic');
    await put(tiny, 'docs/index.md', '# Home\n\n:::note\n\nNote text.\n\n:::\n\nimport Example from "./sample.js";\n\n<script>globalThis.notAllowed = 1;</script>\n');
    for (const base of ['/', '/test/']) {
        await config(tiny, {base});
        // .markdown became a supported Markdown suffix in 0.45.0.
        for (const ext of ['mdx', 'mdoc', 'rst', 'adoc', 'html', 'json']) {
            await put(tiny, `docs/sample.${ext}`, 'synthetic content');
            console.log('format', base, run(tiny, 'check', new RegExp(`Unsupported content file: sample\\.${ext}`)));
            await rm(path.join(tiny, `docs/sample.${ext}`));
        }
        run(tiny, 'build');
        const html = await readFile(path.join(tiny, 'dist-docs/index.html'), 'utf8');
        assert.ok(html.includes(':::note')); assert.ok(html.includes('import Example from'));
        assert.doesNotMatch(html, /<script\b|globalThis\.notAllowed/);
        await put(tiny, 'docs/index.md', '---\ntitle: Draft\ndraft: true\n---\nPrivate material.\n');
        await config(tiny, {base, frontmatter: true});
        console.log('draft', base, run(tiny, 'check', /draft content is not supported/));
        await put(tiny, 'docs/index.md', '# Home\n\n:::note\n\nNote text.\n\n:::\n\nimport Example from "./sample.js";\n\n<script>globalThis.notAllowed = 1;</script>\n');
    }
    console.log('Compatibility checks passed; no external config or MDX execution, browser or full-site migration claim.');
} finally {await rm(root, {recursive: true, force: true});}
