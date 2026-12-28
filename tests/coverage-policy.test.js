import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../scripts/check-coverage.mjs', import.meta.url));
const metrics = ['statements', 'branches', 'functions', 'lines'];
const count = (total, covered = total, skipped = 0) => ({ total, covered, skipped, pct: 100 });
const baseline = { branchBaseline: { covered: 2793, total: 2816 }, files: { 'document.js': { branches: 23 } } };

// Synthetic reports test the checker; they are not production coverage.
async function check(t, edit = () => {}) {
    const root = await mkdtemp(path.join(tmpdir(), 'lume-docs-coverage-policy-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    for (const dir of ['src', 'scripts', 'coverage']) await mkdir(path.join(root, dir));
    const file = path.join(root, 'src/document.js'), cleanFile = path.join(root, 'src/clean.js');
    const rows = {
        [file]: { statements: count(100), branches: count(2716, 2693), functions: count(10), lines: count(100) },
        [cleanFile]: { statements: count(100), branches: count(100), functions: count(10), lines: count(100) }
    };
    const fixture = { rows, file, cleanFile, source: 'export const a = 1;', tamper: () => {} };
    edit(fixture);
    const total = Object.fromEntries(metrics.map(metric => [metric, Object.values(rows).map(row => row[metric])
        .reduce((sum, item) => count(sum.total + item.total, sum.covered + item.covered, sum.skipped + item.skipped), count(0))]));
    const report = { total, ...rows };
    fixture.tamper(report);
    await writeFile(file, fixture.source);
    await writeFile(cleanFile, 'export const b = 2;');
    await writeFile(path.join(root, 'scripts/coverage-debt.json'), JSON.stringify(baseline));
    await writeFile(path.join(root, 'coverage/coverage-summary.json'), JSON.stringify(report));
    const results = [[], ['--strict']].map(flags => spawnSync(process.execPath, [checker, ...flags], { cwd: root, encoding: 'utf8' }));
    for (const result of results) assert.ifError(result.error);
    return results;
}
function rejects(results, message) {
    for (const result of results) {
        assert.equal(result.status, 1, result.stdout + result.stderr);
        assert.match(result.stderr, message);
    }
}
test('coverage policy accepts the measured 99.18% with all other metrics complete', async t => {
    for (const result of await check(t)) {
        assert.equal(result.status, 0, result.stderr);
        assert.match(result.stdout, /branches: 2793\/2816 \(99.18%\)/);
    }
    for (const result of await check(t, ({rows, file}) => { rows[file].branches = count(2714, 2691); })) {
        assert.equal(result.status, 0, result.stderr);
        assert.match(result.stdout, /branches: 2791\/2814 \(99.18%\)/);
    }
});
test('coverage policy rejects below 99% despite reported percentage', async t => {
    rejects(await check(t, ({rows, file}) => { rows[file].branches = count(2716, 2687); }), /Branch coverage is below the required 99%/);
});
test('coverage policy rejects regression above 99% with unchanged miss count', async t => {
    rejects(await check(t, ({rows, file}) => { rows[file].branches = count(2700, 2677); }), /Branch coverage regressed below the recorded 99\.18% baseline/);
});
for (const metric of ['statements', 'functions', 'lines']) {
    test('coverage policy rejects one missed ' + metric + ' range', async t => {
        rejects(await check(t, ({rows, file}) => { rows[file][metric].covered--; }), new RegExp('1 uncovered ' + metric + '; maximum 0'));
    });
}
test('coverage policy rejects a new file miss even with overall improvement', async t => {
    rejects(await check(t, ({rows, file, cleanFile}) => {
        rows[file].branches.covered += 10;
        rows[cleanFile].branches.covered--;
    }), /clean.js: 1 uncovered branches; maximum 0/);
});
test('coverage policy rejects omitted files, skip/ignore, and inconsistent totals', async t => {
    rejects(await check(t, ({rows, cleanFile}) => { delete rows[cleanFile]; }), /every authored JS file/);
    rejects(await check(t, ({rows, file}) => { rows[file].branches.skipped = 1; }), /cannot skip branches/);
    rejects(await check(t, fixture => { fixture.source = '// c8 ignore next\nexport const a = 1;'; }), /cannot ignore coverage ranges/);
    rejects(await check(t, fixture => { fixture.tamper = report => { report.total.branches.covered++; }; }), /Invalid aggregate branches covered count/);
});
