import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [playwright, executablePath, url, receipt, axe, screenshotDir] = process.argv.slice(2);
const { chromium } = await import(pathToFileURL(playwright));

function focusState() {
    const el = document.activeElement;
    const region = el.closest('article table,article pre');
    if (!region) return el === document.body ? false : null;
    const style = getComputedStyle(el);
    const focused = {
        tag: el.tagName,
        ring: el.matches(':focus-visible') && style.outlineStyle === 'solid' && parseFloat(style.outlineWidth) > 0,
        scroll: region.scrollLeft,
        range: region.scrollWidth - region.clientWidth,
        direction: getComputedStyle(region).direction,
    };
    if (el.tagName !== 'A') return focused;

    const clipStart = Math.max(0, region.getBoundingClientRect().left + region.clientLeft);
    const clipEnd = Math.min(innerWidth, clipStart + region.clientWidth);
    const box = el.getBoundingClientRect();
    const fragments = [...el.getClientRects()].filter(r => r.width && r.height);
    const clipped = fragments.some(r => r.left < clipStart - .5 || r.right > clipEnd + .5);
    const visible = fragments.some(r => r.right > clipStart && r.left < clipEnd && r.bottom > 0 && r.top < innerHeight);
    const outset = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);

    // These samples have solid colors or transparent backgrounds through to the body.
    // Fail on layers the calculation cannot model.
    let bg;
    for (let ancestor = el; ancestor; ancestor = ancestor.parentElement) {
        const computed = getComputedStyle(ancestor);
        if (computed.backgroundImage !== 'none' || computed.opacity !== '1') throw Error('Unsupported contrast layer');
        if (!bg && computed.backgroundColor !== 'rgba(0, 0, 0, 0)') bg = computed.backgroundColor;
    }
    function luminance(color) {
        const match = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(color);
        if (!match) throw Error('Expected a solid sRGB color: ' + color);
        const channels = match.slice(1).map(value => {
            const s = Number(value) / 255;
            return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
        });
        return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
    }
    const [low, high] = [luminance(style.color), luminance(bg)].sort((a, b) => a - b);
    return {
        ...focused, text: el.textContent, clipped, visible,
        ringClipped: box.left - outset < clipStart - .5 || box.right + outset > clipEnd + .5,
        contrast: { foreground: style.color, background: bg, ratio: (high + .05) / (low + .05) },
    };
}

async function walk(page, visit) {
    for (let i = 0; i < 400; i++) {
        await page.keyboard.press('Tab');
        const focus = await page.evaluate(focusState);
        if (focus === false) return;
        if (focus) await visit(focus);
    }
    throw Error('Tab order did not wrap');
}

async function audit(context, width, scheme, suffix) {
    const page = await context.newPage();
    try {
        assert.equal((await page.goto(url)).status(), 200);
        const layout = await page.evaluate(() => ({
            viewport: innerWidth,
            pixelRatio: devicePixelRatio,
            pageOverflow: document.documentElement.scrollWidth - innerWidth,
            direction: getComputedStyle(document.documentElement).direction,
            scripts: document.scripts.length,
            tableLinks: document.querySelectorAll('article table a').length,
            regions: [...document.querySelectorAll('article table,article pre')].map(el => ({
                tag: el.tagName, width: el.clientWidth, content: el.scrollWidth,
            })),
        }));
        const links = [];
        let screenshotTaken = false;
        await walk(page, async focus => {
            if (focus.tag !== 'A') return;
            links.push(focus);
            if (screenshotDir && !screenshotTaken && width === 320 && scheme === 'light' &&
                focus.text === 'Public representation caching') {
                await page.screenshot({ path: join(screenshotDir, receipt + suffix + '.png') });
                screenshotTaken = true;
            }
        });
        assert.equal(links.length, layout.tableLinks);
        assert.equal(layout.pageOverflow, 0);
        assert.equal(layout.scripts, 0);
        assert.ok(links.every(link => link.visible && link.ring && link.contrast.ratio >= 4.5));
        const byRegion = {};
        await page.reload();
        await walk(page, async focus => {
            if (focus.tag === 'A' || !focus.range || byRegion[focus.tag]) return;
            const go = focus.direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
            await page.keyboard.press(go);
            for (let i = 0; i < 12; i++) {
                await new Promise(resolve => setTimeout(resolve, 25));
                const after = await page.evaluate(focusState);
                if (after.scroll === focus.scroll) continue;
                byRegion[focus.tag] = { key: go, before: focus.scroll, after: after.scroll, ring: after.ring };
                break;
            }
            assert.ok(byRegion[focus.tag]?.ring, focus.tag + ' did not show a focus ring and scroll on ' + go);
        });
        return {
            ...layout,
            links: links.length,
            clipped: links.filter(link => link.clipped || link.ringClipped),
            maxTabScroll: Math.max(0, ...links.map(link => Math.abs(link.scroll))),
            contrast: [...new Map(links.map(link => [link.contrast.ratio, link.contrast])).values()],
            arrowScroll: byRegion,
        };
    } finally {
        await page.close();
    }
}

const browser = await chromium.launch({ executablePath });
try {
    for (const width of process.env.LUME_WIDE ? [320, 640, 1280] : [320]) {
        for (const scheme of ['light', 'dark']) {
            const context = await browser.newContext({
                viewport: { width, height: 760 }, colorScheme: scheme, javaScriptEnabled: false,
            });
            try {
                const result = await audit(context, width, scheme, '');
                if (receipt.startsWith('candidate')) assert.deepEqual(result.clipped, []);
                console.log(JSON.stringify({ receipt, width, scheme, browser: browser.version(), ...result }));
            } finally {
                await context.close();
            }
        }
    }
    if (axe) {
        const context = await browser.newContext({ viewport: { width: 320, height: 760 }, bypassCSP: true });
        try {
            const page = await context.newPage();
            await page.goto(url);
            await page.addScriptTag({ content: await readFile(axe, 'utf8') });
            const results = await page.evaluate(async () => {
                const { violations, incomplete } = await window.axe.run('article', {
                    runOnly: { type: 'rule', values: ['color-contrast'] },
                });
                const detail = results => results.map(rule => rule.nodes.map(node => node.target));
                return { version: window.axe.version, violations: detail(violations), incomplete: detail(incomplete) };
            });
            console.log(JSON.stringify({ receipt, axe: results }));
        } finally {
            await context.close();
        }
    }
} finally {
    await browser.close();
}

if (process.env.LUME_ZOOM_PROFILES) {
    for (const zoom of [2, 4]) {
        const profile = await mkdtemp(join(process.env.LUME_ZOOM_PROFILES, 'zoom-'));
        try {
            const settings = { partition: { default_zoom_level: { x: Math.log(zoom) / Math.log(1.2) } } };
            await mkdir(join(profile, 'Default'));
            await writeFile(join(profile, 'Default', 'Preferences'), JSON.stringify(settings));
            const context = await chromium.launchPersistentContext(profile, {
                executablePath, viewport: null, javaScriptEnabled: false, args: ['--window-size=1280,1280'],
            });
            try {
                const result = await audit(context, 1280 / zoom, 'light', '-zoom' + zoom);
                assert.equal(result.pixelRatio, zoom);
                assert.equal(result.viewport, 1280 / zoom);
                if (receipt.startsWith('candidate')) assert.deepEqual(result.clipped, []);
                console.log(JSON.stringify({ receipt, zoom, ...result }));
            } finally {
                await context.close();
            }
        } finally {
            await rm(profile, { recursive: true, force: true });
        }
    }
}
