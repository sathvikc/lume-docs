// Pass the old checkout as the first argument. Set CHROMIUM for an existing
// browser build and PROOF_DIR to save small before/after screenshots.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import * as current from '../../src/index.js';

const previousRoot = process.argv[2];
if (!previousRoot) throw new Error('Usage: node benchmark/nested-search-sections/verify.mjs OLD_CHECKOUT');
const previous = await import(pathToFileURL(path.resolve(previousRoot, 'src/index.js')));
const own = fileURLToPath(new URL('../../', import.meta.url));
const tmp = await mkdtemp(path.join(tmpdir(), 'lume-search-proof-'));
const assets = process.env.PROOF_DIR;
const evidence = { node: process.version, own: [], fixture: [], browser: [], timing: [] };

async function inventory(directory) {
    const entries = await readdir(directory, { recursive: true, withFileTypes: true });
    const files = entries.filter(entry => entry.isFile()).map(entry => path.join(entry.parentPath, entry.name)).sort();
    const result = {};
    for (const file of files) {
        const content = await readFile(file);
        result[path.relative(directory, file)] = { bytes: content.length, sha256: createHash('sha256').update(content).digest('hex') };
    }
    return result;
}

async function compare(root, config) {
    const oldDir = 'output-before', newDir = 'output-after';
    await previous.build({ ...config, outDir: oldDir }, root);
    await current.build({ ...config, outDir: newDir }, root);
    const old = await inventory(path.join(root, oldDir)), next = await inventory(path.join(root, newDir));
    assert.deepEqual(Object.keys(next), Object.keys(old));
    const changed = Object.keys(old).filter(key => old[key].sha256 !== next[key].sha256);
    return { files: Object.keys(old).length, changed, bytesBefore: changed.map(key => old[key].bytes), bytesAfter: changed.map(key => next[key].bytes) };
}

try {
    const ownCopy = path.join(tmp, 'own');
    await mkdir(ownCopy);
    for (const directory of ['content', 'site', 'vendor']) await cp(path.join(own, directory), path.join(ownCopy, directory), { recursive: true });
    const ownConfig = (await import('../../lume.config.mjs')).default;
    for (const base of ['/', '/lume-docs/']) {
        const compared = await compare(ownCopy, { ...ownConfig, base });
        assert.deepEqual(compared.changed, []);
        evidence.own.push({ base, ...compared });
    }

    const seed = path.join(tmp, 'fixture');
    await mkdir(path.join(seed, 'docs'), { recursive: true });
    await writeFile(path.join(seed, 'docs/index.md'), '# Home\n\nPlain control prose.\n\n- Before the heading.\n  ## Nested guide\n  uniquenestedbody is a sample sentence.\n- Following list item.\n\n## Other section\n\nUnrelated prose.\n');
    for (const base of ['/', '/project/']) for (const search of [true, 'body', 'body-words']) {
        const compared = await compare(seed, { base, search });
        assert.deepEqual(compared.changed, search === true ? [] : ['_search/index.html']);
        evidence.fixture.push({ base, search, ...compared });
    }

    const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
    try {
        if (assets) await mkdir(assets, { recursive: true });
        for (const [side, library] of [['before', previous], ['after', current]]) {
            const server = await library.serve({ search: 'body', base: '/project/' }, seed, { port: 0 });
            try {
                const page = await browser.newPage({ viewport: { width: 780, height: 520 }, deviceScaleFactor: 1 });
                await page.goto(server.url + '_search/');
                await page.getByRole('searchbox').fill('uniquenestedbody');
                const visible = page.locator('#search-results li:visible a');
                await visible.first().waitFor();
                const expected = side === 'before' ? '/project/' : '/project/#user-content-nested-guide';
                assert.deepEqual(await visible.evaluateAll(nodes => nodes.map(node => node.getAttribute('href'))), [expected]);
                evidence.browser.push({ side, browser: browser.version(), query: 'uniquenestedbody', target: expected });
                if (assets) await page.screenshot({ path: path.join(assets, 'search-section-' + side + '.png'), animations: 'disabled' });
                await visible.click();
                if (side === 'after') {
                    await page.waitForURL('**/#user-content-nested-guide');
                    assert.equal(await page.locator('#user-content-nested-guide').textContent(), 'Nested guide');
                } else await page.waitForURL('**/project/');
                await page.close();
            } finally {
                await server.close();
            }
        }
    } finally {
        await browser.close();
    }

    const run = async (library, outDir) => {
        const start = performance.now(), cpu = process.cpuUsage();
        await library.build({ ...ownConfig, base: '/', outDir }, ownCopy);
        const usage = process.cpuUsage(cpu);
        return { wallMs: +(performance.now()-start).toFixed(2), cpuMs: +((usage.user+usage.system)/1000).toFixed(2) };
    };
    for (let i = 0; i < 3; i++) {
        await run(previous, 'old-time');
        await run(current, 'new-time');
    }
    for (let i = 0; i < 15; i++) {
        const order = i % 2 === 0 ? [['before', previous, 'old-time'], ['after', current, 'new-time']] : [['after', current, 'new-time'], ['before', previous, 'old-time']];
        const pair = {};
        for (const [name, library, output] of order) pair[name] = await run(library, output);
        evidence.timing.push(pair);
    }
    console.log(JSON.stringify(evidence, null, 2));
} finally {
    await rm(tmp, { recursive: true, force: true });
}
