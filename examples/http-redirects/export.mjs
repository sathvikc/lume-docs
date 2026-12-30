// Optional post-build recipe for Lume Docs 0.35.0 or later; not a generator API.
// Only emit exact same-origin rules from the checked static output.
import { realpathSync } from 'node:fs';
import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const route = value => typeof value === 'string' && value.endsWith('/') &&
    /^\/(?:[A-Za-z0-9_][A-Za-z0-9_.-]*\/)*$/.test(value) &&
    !value.split('/').some(part => part.endsWith('.'));
const prefix = value => typeof value === 'string' && value.endsWith('/') && /^\/(?:[A-Za-z0-9_-]+\/)*$/.test(value);
const mapping = value => value && typeof value === 'object' && !Array.isArray(value);
const fail = message => { throw Error(message); };
const html = value => value.replace(/'/g, '&#039;');

function fixedFragment(encoded) {
    if (!encoded) fail('Empty fixed fragment');
    let decoded;
    try { decoded = decodeURIComponent(encoded); }
    catch { fail('Invalid fixed fragment'); }
    if (/[\u0000-\u0020\u007f]/u.test(decoded) || encodeURIComponent(decoded) !== encoded)
        fail('Invalid fixed fragment');
    // Percent-encode the punctuation that encodeURIComponent leaves alone,
    // notably "*" which has a special meaning in a provider rule.
    return encoded.replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

export function exactRules({ base, provider, status = '302', pages, redirects }) {
    if (!prefix(base)) fail('Use the actual build base, / or /project/');
    if (!['cloudflare-pages', 'netlify'].includes(provider)) fail('Choose cloudflare-pages or netlify');
    if (!['301', '302'].includes(status)) fail('Choose 302 for testing or 301 for permanent redirects');
    if (!Array.isArray(pages) || !pages.length || !mapping(redirects) || !Object.keys(redirects).length)
        fail('Expected nonempty generated manifest.json and redirects.json');
    const pageRoutes = new Map();
    for (const page of pages) {
        if (!route(page?.route) || pageRoutes.has(page.route.toLowerCase())) fail('Invalid or duplicate manifest route');
        pageRoutes.set(page.route.toLowerCase(), page.route);
    }
    const seen = new Set(), rows = [];
    for (const [from, destination] of Object.entries(redirects)) {
        if (!route(from) || typeof destination !== 'string' || seen.has(from.toLowerCase()) || pageRoutes.has(from.toLowerCase()))
            fail('Invalid, duplicate or live redirect source: ' + from);
        seen.add(from.toLowerCase());
        const pieces = destination.split('#');
        const target = pieces[0];
        const logical = target.slice(base.length - 1);
        if (pieces.length > 2 || !route(target) || !target.startsWith(base) ||
            pageRoutes.get(logical.toLowerCase()) !== logical)
            fail('Redirect destination must be a generated page at the build base: ' + destination);
        const fragment = pieces.length === 2 ? '#' + fixedFragment(pieces[1]) : '';
        const source = base.slice(0, -1) + from;
        const line = source + ' ' + target + fragment + ' ' + status + (provider === 'netlify' ? '!' : '');
        if (provider === 'cloudflare-pages' && line.length > 1000) fail('Cloudflare Pages rule exceeds 1,000 characters');
        rows.push({ from, destination, logical, source, location: target + fragment, line });
    }
    if (provider === 'cloudflare-pages' && rows.length > 2000) fail('Cloudflare Pages allows 2,000 static rules');
    return rows.sort((a,b) => a.source < b.source ? -1 : a.source > b.source ? 1 : 0);
}

// Refuse the wrong output or stale manifest/redirect pairs. This is a
// read-only helper for trusted build artifacts, not a hostile-file parser.
export async function exportRules(outDir, options) {
    const root = await realpath(outDir);
    const read = async file => {
        const actual = await realpath(path.join(root, file));
        const relative = path.relative(root, actual);
        if (!relative || relative === '..' || relative.startsWith('..'+path.sep) || path.isAbsolute(relative))
            fail('File is outside the build output: ' + file);
        return readFile(actual, 'utf8');
    };
    if (await read('.lume-docs-output') !== 'lume-docs\n') fail('Expected a Lume Docs build output');
    const pages = JSON.parse(await read('manifest.json'));
    const redirects = JSON.parse(await read('redirects.json'));
    const rows = exactRules({ ...options, pages, redirects });
    for (const row of rows) {
        const fallback = await read(row.from.slice(1) + 'index.html');
        if (!fallback.includes('<meta name="robots" content="noindex">') ||
            !fallback.includes('<meta http-equiv="refresh" content="0; url=' + html(row.destination) + '">'))
            fail('Redirect file does not match generated fallback: ' + row.from);
        await read(row.logical.slice(1) + 'index.html');
    }
    return rows.map(row => row.line).join('\n') + '\n';
}

// Node reports this module at its real path. Compare against the real path of
// the invoked script too, so a symlinked install (pnpm, npm link) still runs;
// keep the plain path for node --preserve-symlinks-main.
const invokedPath = file => { try { return realpathSync(file); } catch { return path.resolve(file); } };
const invoked = process.argv[1] && [invokedPath(process.argv[1]), path.resolve(process.argv[1])].map(file => pathToFileURL(file).href);
if (invoked && invoked.includes(import.meta.url)) {
    try {
        const [outDir, base, provider, status = '302', ...extra] = process.argv.slice(2);
        if (!outDir || !base || !provider || extra.length)
            fail('Usage: node export.mjs <generated-site> <base> <cloudflare-pages|netlify> [301|302]');
        process.stdout.write(await exportRules(outDir, { base, provider, status }));
    } catch (error) {
        console.error('Cannot export redirects: ' + error.message);
        process.exitCode = 1;
    }
}
