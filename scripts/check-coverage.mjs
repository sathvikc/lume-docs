import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const metrics = ['statements', 'branches', 'functions', 'lines'];
const strict = process.argv.includes('--strict');
const summary = JSON.parse(await readFile('coverage/coverage-summary.json', 'utf8'));
const baseline = JSON.parse(await readFile('scripts/coverage-debt.json', 'utf8'));
const source = path.resolve('src');
const files = (await readdir(source, { withFileTypes: true, recursive: true }))
    .filter(entry => entry.isFile() && entry.name.endsWith('.js'))
    .map(entry => path.join(entry.parentPath, entry.name));
const reportFiles = Object.keys(summary).filter(file => file !== 'total');
assert.deepEqual([...reportFiles].sort(), [...files].sort(), 'Coverage must include every authored JS file in src/');
assert(files.length > 0);
const missing = [];
for (const file of [...files].sort()) {
    const relative = path.relative(source, file).split(path.sep).join('/');
    const text = await readFile(file, 'utf8');
    assert(!/(?:\/\*|\/\/)\s*(?:v8|c8|istanbul)\s+ignore\b/i.test(text), relative + ' cannot ignore coverage ranges');
    for (const metric of metrics) {
        const value = summary[file][metric];
        assert.equal(value.skipped, 0, relative + ' cannot skip ' + metric);
        const uncovered = value.total - value.covered;
        const allowed = strict ? 0 : baseline[relative]?.[metric] ?? 0;
        if (uncovered > allowed) missing.push(`${relative}: ${uncovered} uncovered ${metric}; maximum ${allowed}`);
    }
}
for (const metric of metrics) {
    const value = summary.total[metric];
    console.log(`${metric}: ${value.covered}/${value.total} (${value.pct}%)`);
}
if (missing.length) {
    console.error(missing.join('\n'));
    process.exitCode = 1;
}
