import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const metrics = ['statements', 'branches', 'functions', 'lines'];
const summary = JSON.parse(await readFile('coverage/coverage-summary.json', 'utf8'));
const { branchBaseline, files: baseline } = JSON.parse(await readFile('scripts/coverage-debt.json', 'utf8'));
const source = path.resolve('src');
const files = (await readdir(source, { withFileTypes: true, recursive: true }))
    .filter(entry => entry.isFile() && entry.name.endsWith('.js'))
    .map(entry => path.join(entry.parentPath, entry.name));
const reportFiles = Object.keys(summary).filter(file => file !== 'total');
assert.deepEqual([...reportFiles].sort(), [...files].sort(), 'Coverage must include every authored JS file in src/');
assert(files.length > 0);
const missing = [];
const measured = Object.fromEntries(metrics.map(metric => [metric, { total: 0, covered: 0 }]));
for (const [file, limits] of Object.entries(baseline)) {
    assert(Number.isSafeInteger(limits.branches) && limits.branches >= 0, file + ' has an invalid branch limit');
}
for (const file of [...files].sort()) {
    const relative = path.relative(source, file).split(path.sep).join('/');
    const text = await readFile(file, 'utf8');
    assert(!/(?:\/\*|\/\/)\s*(?:v8|c8|istanbul)\s+ignore\b/i.test(text), relative + ' cannot ignore coverage ranges');
    for (const metric of metrics) {
        const value = summary[file][metric];
        assert.equal(value.skipped, 0, relative + ' cannot skip ' + metric);
        assert(Number.isSafeInteger(value.total) && Number.isSafeInteger(value.covered) && value.total >= value.covered && value.covered >= 0, relative + ' has invalid ' + metric + ' counts');
        measured[metric].total += value.total;
        measured[metric].covered += value.covered;
        const uncovered = value.total - value.covered;
        const allowed = metric === 'branches' ? baseline[relative]?.branches ?? 0 : 0;
        if (uncovered > allowed) missing.push(`${relative}: ${uncovered} uncovered ${metric}; maximum ${allowed}`);
    }
}
for (const metric of metrics) {
    const { total, covered } = measured[metric];
    assert(total > 0, 'No measured ' + metric);
    assert.equal(summary.total[metric].total, total, 'Invalid aggregate ' + metric + ' total');
    assert.equal(summary.total[metric].covered, covered, 'Invalid aggregate ' + metric + ' covered count');
    assert.equal(summary.total[metric].skipped, 0, 'Cannot skip aggregate ' + metric);
    console.log(`${metric}: ${covered}/${total} (${(100 * covered / total).toFixed(2)}%)`);
}
// Exact counts, not rounded percentages. Both validation and release use the
// same global floor and file-level limits; do not allow coverage regressions.
const atLeast = (count, threshold) => BigInt(count.covered) * BigInt(threshold.total) >= BigInt(threshold.covered) * BigInt(count.total);
assert(Number.isSafeInteger(branchBaseline.total) && Number.isSafeInteger(branchBaseline.covered) && branchBaseline.total > 0 && branchBaseline.covered <= branchBaseline.total && atLeast(branchBaseline, { covered: 99, total: 100 }), 'Invalid branch coverage baseline');
if (!atLeast(measured.branches, { covered: 99, total: 100 })) missing.push('Branch coverage is below the required 99%');
// V8 can report different counts for already-covered ranges on equivalent
// runs. Ratchet to the observed hundredth of a percent, measured from the
// exact counts, and keep the same per-file uncovered limits.
const basisPoints = BigInt(branchBaseline.covered) * 10000n / BigInt(branchBaseline.total);
if (!atLeast(measured.branches, { covered: basisPoints, total: 10000 })) missing.push(`Branch coverage regressed below the recorded ${(Number(basisPoints) / 100).toFixed(2)}% baseline`);
if (missing.length) {
    console.error(missing.join('\n'));
    process.exitCode = 1;
}
