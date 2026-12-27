import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const [work, installed, cost, ssr] = process.argv.slice(2).map(arg => resolve(arg));
const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { maxBuffer: 16 * 1024 * 1024 });
const copies = {
  cost: { root: cost, repository: 'sathvikc/copilot-cost-analyzer',
    commit: '1a5ca8d024fe32b2098083c2f29260f34a2a287f', readme: 'README.md',
    paths: ['assets/screenshots/dashboard.png', 'assets/screenshots/demo.gif', 'assets/screenshots/session-cache.png',
      'assets/screenshots/session-conversation.png', 'assets/screenshots/session-model-switch.png', 'assets/screenshots/session-timeline.png'],
    section: 'screenshots' },
  ssr: { root: ssr, repository: 'sathvikc/lume-ssr',
    commit: 'a1cd2e0e1a56dcaaac46d28417ca92f93229f907', readme: 'examples/screenshots/README.md',
    paths: ['form-complete', 'form-pending', 'inventory-search', 'inventory-validation', 'ordered-report-complete',
      'ordered-report-pending', 'selective-cart', 'svg-mathml'].map(name => 'examples/screenshots/images/' + name + '.png'),
    external: ['express-http', 'inventory', 'ordered-report', 'selective-enhancement', 'foreign-content'],
    section: 'native-form' }
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const sources = {};
for (const [name, {root, repository, commit, readme, paths, external, section}] of Object.entries(copies)) {
  const cwd = resolve(work, name);
  const files = Object.fromEntries([readme, ...paths].map(path => [path, git(root, 'show', commit + ':' + path)]));
  if (external) assert.equal((files[readme].toString().match(/\]\(\.\.\//g) ?? []).length, external.length);
  const tree = git(root, 'rev-parse', commit + '^{tree}').toString().trim();
  // Preserve the repository-relative Markdown and map its omitted files to pinned links.
  const externalFiles = external
    ? ['examples/screenshots/manifest.json', ...external.map(path => 'examples/' + path + '/README.md')]
    : ['LICENSE'];
  const probeConfig = { title: name === 'cost' ? 'Copilot Cost Analyzer' : 'Lume SSR', headingIds: 'github',
    githubSource: { repository, commit, externalFiles },
    ...(external ? { entry: '/examples/screenshots/' } : {}) };
  for (const [path, bytes] of Object.entries(files)) {
    const out = resolve(cwd, 'docs', path);
    await mkdir(dirname(out), {recursive: true});
    await writeFile(out, bytes);
  }
  await writeFile(resolve(cwd, 'lume.config.mjs'), `
const config = ${JSON.stringify(probeConfig)};
const themeFile = process.env.PROBE_CSS;
export default { ...config, base: process.env.PROBE_BASE ?? '/', outDir: process.env.PROBE_OUT ?? 'dist-docs',
  ...(process.env.PROBE_RTL ? { dir: 'rtl' } : {}), ...(themeFile ? { theme: { css: themeFile } } : {}) };
`);
  sources[name] = {repository, commit, tree, route: external ? '/examples/screenshots/' : '/', section,
    selector: external ? '/images/' : '/assets/screenshots/',
    files: Object.fromEntries(Object.entries(files).map(([path, bytes]) => [path, {
      blob: git(root, 'rev-parse', commit + ':' + path).toString().trim(), bytes: bytes.length, sha256: sha256(bytes)
    }]))};
}
const pkg = JSON.parse(await readFile(resolve(installed, 'node_modules/lume-docs/package.json')));
assert.equal(pkg.version, '0.44.2');
await writeFile(resolve(work, 'sources.json'), JSON.stringify(sources, null, 2) + '\n');
