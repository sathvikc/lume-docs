# Opt-in build-time code highlighting

Starlight uses [Expressive Code](https://starlight.astro.build/guides/authoring-content/)
and VitePress uses [Shiki](https://vitepress.dev/guide/markdown). Both establish
syntax colors as a familiar documentation feature. Shiki's
[intermediate token API](https://shiki.style/guide/install) avoids accepting a
highlighter's generated HTML. Lume Docs instead keeps its plain default and
adds a trusted optional callback that can return only exact text/class tokens.

## Reproduce the installed browser proof

Use the actual Lume SSR site at commit
`4a1ba45bad48ca07f1ddae4762004778d3ffd828`, run `node site/prepare.mjs`,
and install the packed 0.34.0 baseline (2c9b7b4) and 0.35.0 candidate in
separate consumers. In a third disposable project install
`npm install -D --save-exact shiki@4.8.2`. Run:

```sh
PLAYWRIGHT_CORE=/absolute/path/to/playwright-core/index.mjs \
CHROMIUM=/absolute/path/to/chromium \
node benchmark/highlight/probe.mjs \
  /absolute/path/to/ssr \
  /absolute/path/to/baseline/node_modules/lume-docs/src/cli.js \
  /absolute/path/to/candidate/node_modules/lume-docs/src/cli.js \
  /absolute/path/to/shiki-consumer
```

The script copies actual source/config/theme into a temporary project;
neither source repository is modified. At each of root and /lume-ssr/,
31 generated default files were byte-identical, all 49 real block code
texts matched exactly in the browser, and 49 were colored using pinned
Shiki. At 320px, all 15 pages remained readable without horizontal
document overflow or client JavaScript; native pre keyboard focus was
observed, spans added no focus stops. In both site color schemes the
smallest observed computed contrast ratio was 7.05:1 on the fixed dark
code panel. No external network requests were allowed. With optional copy controls enabled, a real browser button activation delivered the exact highlighted block text to a controlled clipboard-write mock at both bases; no OS clipboard claim. These are actual
Chromium checks, not a universal accessibility certification or performance
comparison.

The published-source Lume.js v2.8 fixture (d1cb63c, ten pinned versions,
403 source /406 rendered pages, 46 redirects) retained all 459 output
file hashes at root and /lume-js/ with the callback absent. The full
core suite passed 99 tests; a strict TypeScript 5.9.3 installed-package consumer passed. A custom highlighter must choose accessible
CSS; the generator validates text/class safety, not arbitrary palettes.
