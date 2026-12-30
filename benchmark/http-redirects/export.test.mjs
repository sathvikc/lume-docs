import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exactRules } from '../../examples/http-redirects/export.mjs';

const good = { base:'/pkg/', provider:'cloudflare-pages', pages:[{route:'/usage/'}], redirects:{'/old/':'/pkg/usage/'} };
const compile = overrides => exactRules({...good,...overrides});
test('exact routes add the source base once, keep targets and force Netlify fallback replacement', () => {
    assert.deepEqual(compile({}).map(r=>r.line), ['/pkg/old/ /pkg/usage/ 302']);
    assert.deepEqual(compile({provider:'netlify',status:'301'}).map(r=>r.line), ['/pkg/old/ /pkg/usage/ 301!']);
    assert.deepEqual(compile({base:'/',redirects:{'/z/':'/usage/#caf%C3%A9','/a/':'/usage/'}}).map(r=>r.line),
        ['/a/ /usage/ 302','/z/ /usage/#caf%C3%A9 302']);
    assert.equal(compile({redirects:{'/old/':'/pkg/usage/#one*'}})[0].location,'/pkg/usage/#one%2A');
});
test('reject unsupported sources, destinations, base, chains, duplicates and provider limits', () => {
    for(const from of ['//evil/','/../','/a/../../','/a//','/a/*/','/a/:id/','/a/%2E%2E/','/a./','/a/\n','/a/\r','/a/?q=1','/usage/']){
        assert.throws(()=>compile({redirects:{[from]:'/pkg/usage/'}}), undefined, from);
    }
    for(const destination of ['https://example.test/','//example.test/','/pkg/../usage/','/pkg/usage/?q=1','/pkg/usage/\n','/pkg/usage/#','/pkg/usage/#a#b','/pkg/usage/#%FF','/pkg/usage/#%0A','/pkg/usage/#raw space','/pkg/usage/#raw*#','/usage/','/pkg/Usage/','/pkg/old/','/pkg/missing/']){
        assert.throws(()=>compile({redirects:{'/old/':destination}}),undefined,destination);
    }
    assert.throws(()=>compile({redirects:{'/old/':'/pkg/usage/','/OLD/':'/pkg/usage/'}}));
    assert.throws(()=>compile({redirects:{'/old/':'/pkg/other/','/other/':'/pkg/old/'}}));
    assert.throws(()=>compile({pages:[{route:'/usage/'},{route:'/Usage/'}]}));
    for(const base of ['/pkg/\n','//','/../','/pkg./','/a//','/pkg','https://host/'])assert.throws(()=>compile({base}));
    assert.throws(()=>compile({provider:'unknown'}));
    assert.throws(()=>compile({status:'200'}));
    assert.throws(()=>compile({redirects:{}}));
    assert.throws(()=>compile({redirects:{['/'+ 'a'.repeat(1000)+'/']:'/pkg/usage/'}}));
    assert.throws(()=>compile({redirects:Object.fromEntries(Array.from({length:2001},(_,i)=>['/old-'+i+'/','/pkg/usage/']))}));
});
test('runs when invoked through a symlinked install path', async () => {
    const { mkdtemp, symlink, mkdir, rm } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { spawnSync } = await import('node:child_process');
    const path = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const dir = await mkdtemp(path.join(tmpdir(), 'lume-redirects-link-'));
    try {
        const real = fileURLToPath(new URL('../../examples/http-redirects/', import.meta.url));
        await mkdir(path.join(dir, 'node_modules/lume-docs/examples'), { recursive: true });
        await symlink(real, path.join(dir, 'node_modules/lume-docs/examples/http-redirects'), 'junction');
        const run = spawnSync(process.execPath, [path.join(dir, 'node_modules/lume-docs/examples/http-redirects/export.mjs')], { encoding: 'utf8' });
        // Without arguments the script must reach its usage check, not exit silently.
        assert.equal(run.status, 1);
        assert.match(run.stderr, /Cannot export redirects: Usage:/);
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
});
