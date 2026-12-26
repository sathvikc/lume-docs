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

### Unicode boundary regression

Independent review found that separate UTF-16 surrogate halves could pass
substring equality but serialize as two replacement characters in styled
spans. The callback now rejects a boundary that divides a surrogate pair,
even when one token is plain text. The diagnostic includes the file,
language and instruction to keep the complete code point in one token.
The contract concerns rendered Unicode code text, not arbitrary invalid
source-byte encodings; ordinary decoding behavior is unchanged.

Run `unicode-probe.mjs <corrected installed CLI>` using the same
PLAYWRIGHT_CORE and CHROMIUM environment variables. At root and /pkg/,
Chromium retained exact mixed ASCII, BMP, combining and supplementary
characters, delivered exact code to the controlled clipboard write mock,
rejected a deliberately split emoji through installed check/build and
watched rebuild, kept previous output bytes and browser navigation intact,
and recovered automatically after a valid edit. JS-disabled manual
reading was exact too. Full suite: 100 tests.

The corrected package also repeated the complete SSR browser proof
(49 exact colored blocks, 7.05:1 minimum, 31 identical default files at
each base) and both 459-file Lume.js default-output comparisons.
Pinned Shiki 4.8.2 also returned intact mixed-Unicode tokens in the nine
tested language grammars (JS, TS, HTML, CSS, JSON, Markdown, Python,
Rust, Bash); this is not a universal grammar guarantee.
