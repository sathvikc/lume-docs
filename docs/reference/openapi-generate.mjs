// Optional consumer build script, not part of the Lume Docs generator runtime.
// Run in the project root with a reviewed, bundled OpenAPI JSON file.
import assert from 'node:assert/strict';
import { readFile, readdir, mkdir, writeFile, rm, lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createOpenApiMarkdownRenderer } from '@scalar/openapi-to-markdown';

const methods = new Set(['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace']);
const forbidden = new Set(['$self', '$id', '$dynamicRef', '$recursiveRef', 'externalValue']);
const pointer = (document, ref) => {
    assert(typeof ref === 'string' && ref.startsWith('#/'), 'Use bundled, local JSON Pointer references only');
    return decodeURIComponent(ref.slice(2)).split('/').reduce((value, segment) => {
        const key = segment.replaceAll('~1', '/').replaceAll('~0', '~');
        assert(value && Object.hasOwn(value, key), 'Unresolved local reference: ' + ref);
        return value[key];
    }, document);
};

export function checkBundle(document) {
    assert(/^3\.[01]\.\d+$/.test(document?.openapi), 'This recipe accepts bundled OpenAPI 3.0/3.1 JSON');
    const visit = value => {
        if (!value || typeof value !== 'object') return;
        for (const [key, child] of Object.entries(value)) {
            assert(!forbidden.has(key), 'Unsupported external or scoped input: ' + key);
            if (key === '$ref') pointer(document, child);
            else visit(child);
        }
    };
    visit(document);
}

export async function generate(document, out = 'docs/api') {
    checkBundle(document);
    const operations = [];
    const files = new Set();
    for (const [path, item] of Object.entries(document.paths ?? {})) {
        assert(!item.$ref, 'This recipe expects inline path items: ' + path);
        for (const [method, op] of Object.entries(item)) {
            if (!methods.has(method)) continue;
            assert(typeof op.operationId === 'string' && op.operationId, 'Missing operationId: ' + method + ' ' + path);
            const file = op.operationId.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.md';
            assert(file !== '.md' && file !== 'index.md' && !files.has(file), 'Duplicate or invalid operation page: ' + file);
            files.add(file);
            operations.push({ path, method, op, file });
        }
    }
    assert(operations.length, 'No path operations');
    const renderer = await createOpenApiMarkdownRenderer(document);
    const pages = new Map();
    for (const { path, method, file } of operations) {
        pages.set(file, await renderer.render({ operation: { path, method } }));
    }
    const intro = await renderer.render({ introduction: true });
    pages.set('index.md', intro + '\n## Operations\n\n' + operations.map(({ file, method, path }) =>
        '- [' + method.toUpperCase() + ' ' + path.replace(/[\\[\]\\\\]/g, '\\\\$&') + '](' + file + ')').join('\n') + '\n');

    // Never clean or replace a hand-written docs directory. Only replace files
    // listed by our earlier successful generation, with a fixed owned folder.
    await mkdir(out, { recursive: true });
    const stat = await lstat(out);
    assert(stat.isDirectory() && !stat.isSymbolicLink(), 'Expected a real generated directory');
    const marker = join(out, '.openapi-generated.json');
    const entries = await readdir(out);
    let previous = [];
    if (entries.length) {
        assert(entries.includes('.openapi-generated.json'), 'Output folder is not owned by this script: ' + out);
        assert((await lstat(marker)).isFile(), 'Invalid generated-file manifest');
        previous = JSON.parse(await readFile(marker, 'utf8'));
        assert(Array.isArray(previous) && previous.every(f => typeof f === 'string' && /^[a-z0-9-]+\.md$/.test(f)), 'Invalid generated-file manifest');
        for (const file of entries) {
            assert(file === '.openapi-generated.json' || previous.includes(file), 'Unexpected file in generated folder: ' + file);
            assert((await lstat(join(out, file))).isFile(), 'Unexpected non-file in generated folder: ' + file);
        }
    }
    for (const [file, md] of pages) await writeFile(join(out, file), md);
    for (const file of previous) if (!pages.has(file)) await rm(join(out, file), { force: true });
    await writeFile(marker, JSON.stringify([...pages.keys()]) + '\n');
    return operations;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const input = JSON.parse(await readFile(process.argv[2] ?? 'openapi.bundle.json', 'utf8'));
    await generate(input);
}
