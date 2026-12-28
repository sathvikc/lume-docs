import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { serve } from '../src/index.js';
import * as search from '../src/search-client.js';
import { searchNavigation } from '../src/search-navigation.js';

const repo = fileURLToPath(new URL('../', import.meta.url));
const rawCoverage = process.env.NODE_V8_COVERAGE;
const screenshotDir = process.env.LUME_DOCS_SCREENSHOTS;
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const temp = await mkdtemp(path.join(tmpdir(), 'lume-docs-browser-'));
let receipt = 0;
const sources = new Map(await Promise.all(['copy-code.js', 'search-client.js', 'search-navigation.js'].map(async file => {
    const filename = path.join(repo, 'src', file);
    return [file, { text: await readFile(filename, 'utf8'), url: pathToFileURL(filename).href }];
})));
const fragments = [
    ...Object.values(search).map(fn => [sources.get('search-client.js'), fn.toString()]),
    [sources.get('search-navigation.js'), searchNavigation.toString()]
];

async function coverage(page) {
    if (!rawCoverage) return async () => {};
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Debugger.enable');
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
    return async () => {
        const { result } = await cdp.send('Profiler.takePreciseCoverage');
        const mapped = new Map();
        function add(script, url, functions) {
            if (!functions.length) return;
            if (!mapped.has(url)) mapped.set(url, { scriptId: script.scriptId, url, functions: [] });
            mapped.get(url).functions.push(...functions);
        }
        for (const script of result) {
            if (!script.url.startsWith('http://127.0.0.1:')) continue;
            const file = new URL(script.url).pathname.split('/').at(-1);
            if (file === 'copy-code.js') {
                const { scriptSource } = await cdp.send('Debugger.getScriptSource', { scriptId: script.scriptId });
                const source = sources.get(file);
                assert.equal(scriptSource, source.text, 'Coverage must match the shipped copy-code source');
                add(script, source.url, script.functions);
            } else if (/^search(?:-[a-z-]+)?\.js$/.test(file)) {
                const { scriptSource } = await cdp.send('Debugger.getScriptSource', { scriptId: script.scriptId });
                for (const [source, fragment] of fragments) {
                    const start = scriptSource.indexOf(fragment);
                    if (start < 0) continue; // Some search modes omit the Arabic ranker.
                    const original = source.text.indexOf(fragment);
                    assert(original >= 0 && source.text.indexOf(fragment, original + 1) === -1);
                    assert.equal(scriptSource.indexOf(fragment, start + 1), -1);
                    const end = start + fragment.length;
                    const offset = original - start;
                    const functions = script.functions.filter(({ ranges: [root] }) =>
                        root.startOffset >= start && root.endOffset <= end
                    ).map(fn => ({ ...fn, ranges: fn.ranges.map(range => ({
                        ...range, startOffset: range.startOffset + offset, endOffset: range.endOffset + offset
                    })) }));
                    add(script, source.url, functions);
                }
            }
        }
        if (mapped.size) {
            await writeFile(path.join(rawCoverage, 'coverage-browser-' + process.pid + '-' + (++receipt) + '.json'),
                JSON.stringify({ result: [...mapped.values()] }));
        }
        await cdp.send('Profiler.stopPreciseCoverage');
        await cdp.detach();
    };
}

async function fixture() {
    const source = path.join(temp, 'docs');
    await mkdir(source);
    await writeFile(path.join(source, 'index.md'), '# Home\n\n[Guide](guide.md#start)\n\n```js\nconst sample = "<script>";\n```\n');
    await writeFile(path.join(source, 'guide.md'), '# Guide\n\n## Start\n\nThe needle hides in this paragraph.\n');
}

async function noScript(url) {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 800 } });
    try {
        const page = await context.newPage();
        const response = await page.goto(url);
        assert.equal(response.status(), 200);
        assert.equal(await page.locator('h1').textContent(), 'Home');
        assert.equal(await page.locator('pre code').textContent(), 'const sample = "<script>";\n');
        await page.keyboard.press('Tab');
        assert.equal(await page.locator(':focus').textContent(), 'Skip to content');
        await page.getByRole('link', { name: 'Guide', exact: true }).last().click();
        assert.match(page.url(), /guide\/#user-content-start$/);
        assert.equal(await page.locator('#user-content-start').textContent(), 'Start');
        assert(await page.locator('html').evaluate(el => el.clientWidth === el.scrollWidth));
        assert.equal((await context.request.get(url + 'missing/')).status(), 404);
        await page.goto(url + '_search/');
        assert.equal(await page.locator('#search-controls').isVisible(), false);
        assert(await page.getByRole('link', { name: /Guide.*Start/ }).isVisible());
    } finally {
        await context.close();
    }
}

async function interactive(url, base) {
    const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
    try {
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const stopCopy = await coverage(page);
        await page.goto(url);
        const copy = page.getByRole('button', { name: 'Copy code' });
        await copy.evaluate(button => button.click());
        assert.equal(await page.getByRole('status').textContent(), '', 'Synthetic clicks cannot access the clipboard');
        await copy.click();
        await page.getByText('Copied', { exact: true }).waitFor();
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'const sample = "<script>";\n');
        // A script reinserted by host navigation must leave one control per fence.
        await page.evaluate(() => new Promise((resolve, reject) => {
            const original = document.querySelector('script[data-copy-messages]');
            const duplicate = document.createElement('script');
            duplicate.src = original.src;
            duplicate.dataset.copyMessages = original.dataset.copyMessages;
            duplicate.onload = resolve;
            duplicate.onerror = reject;
            document.head.append(duplicate);
        }));
        assert.equal(await copy.count(), 1);
        await page.locator('pre').evaluate(pre => { pre.hidden = true; });
        await copy.click();
        await page.getByText('Could not copy. Select the code manually.', { exact: true }).waitFor();

        // If an actual pointer tap hides its own button before the bubbling
        // handler runs, do not copy the code from the now-unavailable control.
        await page.locator('pre').evaluate(pre => { pre.hidden = false; });
        await page.evaluate(async () => {
            await navigator.clipboard.writeText('keep this clipboard text');
            document.addEventListener('click', event => {
                event.target.closest('button').hidden = true;
            }, { capture: true, once: true });
        });
        await copy.click();
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'keep this clipboard text');
        await stopCopy();

        const stopSearch = await coverage(page);
        await page.goto(url + '_search/');
        const input = page.getByRole('searchbox');
        await input.fill('not found');
        await page.getByText(/No matching/).waitFor();
        const term = base === '/' ? 'start' : 'needle';
        await input.fill(term);
        const match = page.getByRole('link', { name: /Guide.*Start/ });
        await match.waitFor();
        assert.equal(await page.locator('#search-results li:visible').count(), 1);
        await match.focus();
        await match.press('Enter');
        await page.waitForURL('**/guide/#user-content-start');
        await page.goBack();
        await input.waitFor();
        assert.equal(await input.inputValue(), term);
        await page.getByRole('button', { name: 'Clear' }).click();
        assert.equal(await input.inputValue(), '');
        assert.equal(await input.evaluate(el => el === document.activeElement), true);
        assert.equal(await page.locator('#search-results li:visible').count(), 3);
        const searchScript = await page.locator('script[src*="/_lume/search"]').getAttribute('src');
        await page.addScriptTag({ url: new URL(searchScript, url).href });
        assert.equal(await page.locator('#search-results li:visible').count(), 3);
        assert.equal(await page.getByRole('searchbox').count(), 1);
        await stopSearch();

        // Capture separately; navigating can discard the previous page's V8 counters.
        const stopEmptySearch = await coverage(page);
        await page.goto(url + '_search/');
        // Following a result without a query must not persist an empty query.
        const emptyQueryResult = page.getByRole('link', { name: /Guide.*Start/ });
        await emptyQueryResult.focus();
        await emptyQueryResult.press('Enter');
        await page.goBack();
        await input.waitFor();
        assert.equal(await input.inputValue(), '');
        assert.equal(await page.evaluate(() => history.state?.lumeDocsSearch), undefined);
        assert.deepEqual(errors, []);
        await stopEmptySearch();
    } finally {
        await context.close();
    }
}


async function fallback(url) {
    for (const mode of ['missing-Lume', 'missing-clipboard', 'clipboard-denied', 'visibility-unsupported', 'visibility-fails']) {
        const context = await browser.newContext();
        try {
            const page = await context.newPage();
            if (mode === 'missing-Lume') await page.route('**/_lume/lume.global.js', route => route.abort());
            else await page.addInitScript(choice => {
                if (choice === 'missing-clipboard') {
                    Object.defineProperty(navigator, 'clipboard', { value: undefined });
                } else if (choice === 'clipboard-denied') {
                    Object.defineProperty(navigator, 'clipboard', {
                        value: { writeText: async () => { throw new DOMException('Permission denied', 'NotAllowedError'); } }
                    });
                } else if (choice === 'visibility-unsupported') {
                    Object.defineProperty(Element.prototype, 'checkVisibility', { value: undefined });
                } else {
                    Object.defineProperty(Element.prototype, 'checkVisibility', {
                        value() { throw new DOMException('Unavailable', 'NotSupportedError'); }
                    });
                }
            }, mode);
            const stopCopy = await coverage(page);
            await page.goto(url);
            const button = page.getByRole('button', { name: 'Copy code' });
            assert.equal(await page.locator('pre code').textContent(), 'const sample = "<script>";\n');
            if (mode === 'clipboard-denied') {
                await button.click();
                await page.getByText('Could not copy. Select the code manually.', { exact: true }).waitFor();
            } else assert.equal(await button.count(), 0);
            await stopCopy();
            if (mode === 'missing-Lume') {
                const stopSearch = await coverage(page);
                await page.goto(url + '_search/');
                assert.equal(await page.getByRole('searchbox').count(), 0);
                assert(await page.getByRole('link', { name: /Guide.*Start/ }).isVisible());
                await stopSearch();
            }
        } finally {
            await context.close();
        }
    }
}


async function localizedSearch() {
    const local = await serve({
        search: 'body-words', lang: 'ar', dir: 'rtl',
        messages: { searchEmpty: 'لا نتائج', searchBodyEmpty: 'لا نتائج' },
    }, temp, { port: 0 });
    try {
        const page = await browser.newPage();
        try {
            const stop = await coverage(page);
            await page.goto(local.url + '_search/');
            assert.equal(await page.locator('html').getAttribute('lang'), 'ar');
            const input = page.getByRole('searchbox');
            await input.fill('غائب');
            const status = page.getByRole('status');
            await page.getByText('لا نتائج', { exact: true }).waitFor();
            assert.equal(await status.getAttribute('lang'), 'ar');
            assert.equal(await status.getAttribute('dir'), 'rtl');
            await input.fill('needle');
            await page.getByRole('link', { name: /Guide.*Start/ }).waitFor();
            assert.equal(await page.locator('#search-results li:visible').count(), 1);
            await stop();
        } finally {
            await page.close();
        }
    } finally {
        await local.close();
    }
}

try {
    await fixture();
    for (const base of ['/', '/project/']) {
        const local = await serve({ base, search: base === '/' ? true : 'body', theme: { copyCode: true } }, temp, { port: 0 });
        try {
            await noScript(local.url);
            await interactive(local.url, base);
            await fallback(local.url);
            console.log(`Chromium ${base}: script-free navigation, 404, copy, search, history, clear and graceful fallbacks`);
        } finally {
            await local.close();
        }
    }
    await localizedSearch();
    console.log('Chromium: localized Arabic word search and status attributes');
    if (screenshotDir) {
        await mkdir(screenshotDir, { recursive: true });
        const config = (await import('../lume.config.mjs')).default;
        const own = await serve(config, repo, { port: 0 });
        try {
            for (const [name, width, height, route, title] of [['desktop', 1200, 760, '', 'Documentation from Markdown'], ['mobile', 390, 820, 'guide/preview/', 'Preview and publish']]) {
                const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
                await page.goto(own.url + route);
                assert.equal(await page.locator('h1').textContent(), title);
                await page.screenshot({ path: path.join(screenshotDir, name + '.png'), animations: 'disabled' });
                await page.close();
            }
        } finally {
            await own.close();
        }
    }
} finally {
    await browser.close();
    await rm(temp, { recursive: true, force: true });
}
