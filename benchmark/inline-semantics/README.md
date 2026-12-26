# Real inline semantics migration evidence

The default generator drops raw HTML. That previously changed an actual documented maximum in primecount from 10 to the power of 31 into the joined digits 1031. Bare native keyboard, subscript and superscript tags can preserve that meaning without opening the raw HTML pipeline.

## Sources and rights

The verifier fetches or reads fixed source and license files, checks both SHA-256 hashes, and extracts the exact line ranges in [sources.json](sources.json). No original file is altered or distributed with this repository.

| Pinned source | License | Matched native tags |
| --- | --- | ---: |
| [GitHub Docs](https://github.com/github/docs/blob/4810584fb4e8cbac9a162cda0bdcad0b35de0dea/content/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax.md) | [CC BY 4.0](https://github.com/github/docs/blob/4810584fb4e8cbac9a162cda0bdcad0b35de0dea/LICENSE) | 10 kbd, 1 sub, 1 sup |
| [Markdown All in One](https://github.com/yzhang-gh/vscode-markdown/blob/066996a8d053f0f8d69978663a41222417b352a8/README.md) | [MIT](https://github.com/yzhang-gh/vscode-markdown/blob/066996a8d053f0f8d69978663a41222417b352a8/LICENSE) | 27 kbd, 2 sup |
| [primecount](https://github.com/kimwalisch/primecount/blob/5721f63eeeff3d8d94a39947ff0a606c695758a5/README.md) | [BSD-2-Clause](https://github.com/kimwalisch/primecount/blob/5721f63eeeff3d8d94a39947ff0a606c695758a5/COPYING) | 1 sup |
| [Thermopack](https://github.com/thermotools/thermopack/blob/d68c794c7342bfc6938eb424a1fbb88b7780b738/README.md) | [Apache-2.0](https://github.com/thermotools/thermopack/blob/d68c794c7342bfc6938eb424a1fbb88b7780b738/LICENSE) | 3 sub |

GitHub's [style guide](https://docs.github.com/en/contributing/style-guide-and-content-model/style-guide) recommends keyboard tags for individual keys. These excerpts also exercise tables, disclosures, scientific numbers and link text. They are not claims that entire foreign sites can migrate unmodified.

## Reproduce

Install packed 0.35.2 (commit `6e2aa1c0e9f1be926800d62b32feac0cd37e2229`) and 0.36.0 separately, then run from the generator checkout:

```sh
PLAYWRIGHT_CORE=/abs/playwright-core/index.mjs CHROMIUM=/abs/chrome-headless-shell \
node benchmark/inline-semantics/verify.mjs \
  /abs/baseline/node_modules/lume-docs/src/cli.js \
  /abs/candidate/node_modules/lume-docs/src/cli.js /tmp/inline-results.json
```

Set `LUME_INLINE_SOURCE` to a local directory with the pinned `id.md` and `id.LICENSE` files if already downloaded. The reference uses the pinned GFM parser's raw HTML passthrough **only** on these verified licensed excerpts in an isolated, JavaScript-disabled browser with external requests blocked. The actual generator never uses that path. It compares real native DOM element text, attributes, browser computed alignment and Chromium accessibility nodes with built output. The committed receipts retain text hashes rather than copied third-party text.

## Observed results

- Chrome for Testing headless shell 156.0.8078.4: both baseline and candidate default emitted zero of the 45 requested tags per base. Opt-in restored all 45 (90 across two bases); native browser DOM text, zero attributes and accessibility-node role/ignored status matched the reference. All 37 keyboard elements per base had a native monospace font, and each of the four subscript and four superscript elements matched the native vertical alignment and named accessibility role. Chromium marks the keyboard element itself ignored (its ordinary text remains); this is not a dedicated speech announcement or screen-reader claim.
- At 320 CSS px in dark mode, the actual pages retained document width. JavaScript-disabled reading and native disclosure opening worked. A separate JavaScript-enabled control with event handlers, remote image, script, iframe, mismatching tags and literal examples emitted no unsafe active markup or external requests.
- All 13 generated files at root and project subpath remained byte-identical by default. Opt-in changed only five intended HTML pages (four excerpts and synthetic control); search, manifest, assets and other files were unchanged. Original ten-version Lume.js imported default build retained all 456 output-file hashes at each base.

See [results](results.json). No arbitrary attributes, raw HTML blocks, framework dialects, new browser script, dependency or full mathematical/search interpretation is introduced. The measured browser accessibility tree is not assistive-technology certification.
