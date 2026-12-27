# Copy a generated heading fragment into Markdown

The Japanese Rust Book already links to the recursive-types section by its ordinary source slug. Installed Lume Docs 0.44.3 generated a working outline permalink for that heading. When the exact fragment was pasted into a Markdown destination, the CLI applied the sanitizer prefix again and reported a missing heading.

## Source and controlled edits

The two original lines are from [rust-lang-ja/book-ja at 5092e5395bf32a65b277c3b1cc1a81ba288c7d46](https://github.com/rust-lang-ja/book-ja/tree/5092e5395bf32a65b277c3b1cc1a81ba288c7d46), tree `46fc158244cbe6af0fe6e98bf1dec1d4f21c7dd8`. The verifier extracts the [source link at line 59](https://github.com/rust-lang-ja/book-ja/blob/5092e5395bf32a65b277c3b1cc1a81ba288c7d46/src/ch15-01-box.md#L59) and its [matching heading at line 133](https://github.com/rust-lang-ja/book-ja/blob/5092e5395bf32a65b277c3b1cc1a81ba288c7d46/src/ch15-01-box.md#L133) verbatim from the checked chapter blob. The upstream copyright is © 2010–2020 The Rust Project Developers. The verifier checks both upstream licenses by blob, copies them to the temporary project, and supplies source and license links. The source is available under [MIT](https://github.com/rust-lang-ja/book-ja/blob/5092e5395bf32a65b277c3b1cc1a81ba288c7d46/LICENSE-MIT) or [Apache-2.0](https://github.com/rust-lang-ja/book-ja/blob/5092e5395bf32a65b277c3b1cc1a81ba288c7d46/LICENSE-APACHE).

The authored shell adds a page title, attribution and spacer paragraphs for a visible scroll test. The two separately labeled controlled copies use the exact fragment shown in the baseline outline. One uses just the fragment and the other prepends the source filename. The scope is a two-line excerpt and its use in the Lume Docs authoring workflow.

## Results

| Operation at `/` and `/project/` | Installed 0.44.3 | Installed 0.44.4 |
| --- | --- | --- |
| Original Japanese link and direct emitted fragment in JavaScript-disabled Chromium | Native heading target reached | Native heading target reached |
| Copied fragment in Markdown | Rejected by `check`, `check --all-links`, `build`, `serve` and startup prerender | Both copied links reached the heading in static preview, on-demand SSR and startup prerender |
| Unknown copied fragment | Reported in `check --all-links` | Rejected by both checks |
| Watched preview | Pasted copy rejected and last good page retained | Pasted copy rebuilt, then an unknown fragment retained the last good page |
| Restore original Markdown in watched preview | Exact disk HTML restored | Exact disk HTML restored |

The browser assertions use the actual link clicks, a fresh direct navigation, the native `:target` selector and the heading’s position in the viewport. GET bodies and HEAD status and MIME match the built pages in each delivery mode. Watch checks compare disk HTML and the served last-good page, allowing for the existing injected preview-refresh script. The grouped-diagnostic, alias, collision, encoding, legacy, version topic, redirect, path safety and footnote controls are in the [test suite](../../tests).

See [the baseline receipt](baseline.json), [the candidate receipt](candidate.json), [package metadata](packages.json) and [historical corpus hashes](release28.json). The browser findings cover Chromium at the recorded version and the two local mounts. The existing Japanese and Arabic language-adoption verifier also passed against the two packages at both mounts. It compared 14 default output files byte-for-byte and verified four localized articles, 26 headings, 42 code blocks and six GET and HEAD routes per mount.

## Reproduce

Install tarballs made with `npm pack --ignore-scripts` from baseline [c46b989aa7224905d74b4d92f264d7d8e16da2a5](https://github.com/sathvikc/lume-docs/tree/c46b989aa7224905d74b4d92f264d7d8e16da2a5) and this checkout into separate projects. Use the CLI symlink in each project's `node_modules/.bin`. Install `playwright-core@1.61.1` in a separate probe project and point the verifier at its ESM entry and a local Chromium binary.

```sh
git clone https://github.com/rust-lang-ja/book-ja /abs/scratch/book-ja
PLAYWRIGHT_CORE=/abs/probe/node_modules/playwright-core/index.mjs \
CHROMIUM=/usr/bin/chromium \
node benchmark/copied-heading-links/verify.mjs /abs/scratch /abs/scratch/book-ja \
  /abs/baseline/node_modules/.bin/lume-docs /abs/candidate/node_modules/.bin/lume-docs
```

For the byte comparison, import the unchanged Lume.js v2.8.0 source using the [released-site fixture instructions](../../examples/lume-js-docs/README.md#separate-released-site-smoke-test-v280). Pass the imported directory and the two installed CLI paths to [the existing corpus comparator](../locale-search/verify-default-corpus.mjs). It compares all output files at both mounts with search off, title search and body search. All 459 files without search and all 472 files in each search mode matched byte-for-byte at each mount. The 31 self-site files also matched at both mounts when built by both tarballs using the original site content. The independent `verify-release-28.mjs` checks routes, code, IDs, version choices and redirects against the original upstream site's builder.
