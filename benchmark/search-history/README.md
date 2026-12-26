# Keep the search when returning from a result

## Decision

The installed 0.38.0 search lost the query and filtered list after visiting a result and pressing browser Back. The [HTML history traversal rules](https://html.spec.whatwg.org/multipage/browsing-the-web.html) allow user agents to restore form state but require resetting autocomplete-off controls. Removing autocomplete-off would invite browser-managed query suggestions without guaranteeing the filtered list is reconstructed. A URL query parameter or fragment would also make the search part of a shareable address (and query parameters can appear in referrers). There is no demonstrated need for that here.

Use [History.replaceState](https://developer.mozilla.org/en-US/docs/Web/API/History/replaceState) with no URL argument, and only on ordinary same-tab result activation, to store the current bounded input in that one search history entry. Restore it and run the existing filter. For a keyboard-selected result, restore focus when the recreated entry has body focus and the result still exists. Clear or edit deletes the namespace; new visits start with the full list. No extra entry, global storage, query sharing or reading-page script. No change to ranking, static fallback, localized status, dependencies or settings. History state may persist locally in a browser, and restricted history may disable restoration.

## Actual pinned fixtures

- MIT-licensed Lume.js at [d03d08b](https://github.com/sathvikc/lume-js/tree/d03d08b05336e83635b9eafefc8f39daddde182f), all 403 original pages across ten versions using [the existing historical import](../../examples/lume-js-docs/README.md). Turn search on for the experiment: title by default, next uses body, 2.6 uses body-words. Do not modify source Markdown. The three explicitly declared historical unavailable links remain warnings.
- Dual MIT/Apache-licensed [Japanese Rust Book](https://github.com/rust-lang-ja/book-ja/blob/5092e5395bf32a65b277c3b1cc1a81ba288c7d46/src/ch01-03-hello-cargo.md) (blob d925594f21f63005c6b44373e465fad401d8c936) and [Arabic Rust Book](https://github.com/Khaled-Ghallab/book-rust-ar/blob/f01222ab7c286f478053bd39b762f3c8603e85f3/src/ch01-03-hello-cargo.md) (blob 4794305866818e6d6bc19db89eaff92c9a41f36f): full pinned Cargo chapters with two out-of-scope relative definitions adapted to pinned source links, source/license attribution and explicit titles. The Japanese chapter is also reused as a localized title control, not a third independent source. The preparation script verifies source and license blobs. No upstream prose or source files are committed.

## Actual browser results

Sandboxed Chrome for Testing headless shell 156.0.8078.4 (archive SHA256 `c3e50596aef52c58f8fda3c6b3411c33d34c88b177b3ed1c2243359fd3b8ba20`), Playwright Core 1.64.1, root and project subpath. Each scenario follows a real result, returns Back, goes Forward, returns Back, refreshes, tests Clear, follows a pointer-activated result, returns Back, edits and refreshes, opens a new collection and opens a direct URL with query/fragment parameters. The query and full ordered list of destinations/hidden flags and status are compared, not simply the top result.

| Real query | Search mode | Matches / initial rows |
| --- | --- | ---: |
| repeat() | title | 13 / 356 |
| computed | next body | 43 / 358 |
| state() | 2.6 body-words | 48 / 354 |
| create + update | title, pointer first | 1 / 356 |
| &lt;object data&gt; | title, actual heading text | 1 / 356 |
| Cargoプロジェクト作成 | localized Japanese word fallback | 4 / 7 |
| إنشاء مشروع | localized Arabic RTL body | 3 / 7 |
| Cargoでプロジェクトを作成する | localized Japanese title | 1 / 7 |

All 32 scenarios (eight queries × two bases × two delivery conditions) lost their filtered lists on the old package, including all four tested return points in each. The new package restored all 128 return points, preserving the exact typed query, order, hidden flags and status. All 28 keyboard-first cases resumed the selected result on both tested Back events. Fresh entries, Clear and subsequent edits leave no saved query; refresh of the edited entry restores the full list. A malicious-looking string produced no matching rows or active markup. No query-bearing generated request or referrer, extra history entry, outside request or page error on the measured search/result flows. Both packages' 32 JS-disabled list checks kept every row visible and controls hidden.

The cold condition uses installed preview with BFCache disabled; the other serves the exact generated output with local cacheable static headers. **No actual Back/Forward Cache restoration was observed even in the second condition** (all pageshow.persisted values false). The cached-DOM reconciliation branch is covered by a focused model test, not proven in a browser with a persisted document. No physical device, WebKit, screen-reader, real CDN or performance claim.

## Regression and transfer

- No-search historical output: all 456 files per mount match exactly.
- Search-enabled historical: 466/469 files per mount match; only the three existing search scripts differ. Localized fixture: 11/14 files per mount match; only its three localized scripts differ. All reading pages, search HTML, static indexes, CSS and navigation are unchanged.
- Offline gzip estimates for unlocalized scripts: title 776→1774 B, body 910→1888 B, body-words 1298→2265 B. This is about 1 KiB added to the selected search page only, not an actual transfer or latency measure.
- 118 tests, including state scoping, restriction fallback and malformed states; both own-site mounts passed (17 pages, three assets). No new public configuration/API/TypeScript declaration.

## Replay

Install separately packed 0.38.0 and 0.38.1 in disposable consumers. Prepare the frozen versioned corpus at both bases using the existing import recipe; save the original config for default byte comparisons. In each imported project, enable the measured modes:

```sh
node --input-type=module -e 'import fs from "node:fs";import c from "./lume.config.mjs";c.search=true;c.collections[0].search="body";c.collections[2].search="body-words";fs.writeFileSync("lume.config.mjs","export default "+JSON.stringify(c,null,2)+";\n")'
```

Prepare the two licensed locale fixtures, each in a new directory:

```sh
node benchmark/search-history/prepare-locales.mjs /path/to/locale-root /
node benchmark/search-history/prepare-locales.mjs /path/to/locale-sub /lume-js/
```

For each installed CLI, run check/build in the four projects, then run the probe with that CLI and browser binary. Use distinct receipt names for old and new. For the locale run set SEARCH_HISTORY_LOCALES=1 and pass the locale project directories instead.

```sh
node benchmark/search-history/probe.mjs /path/to/installed/src/cli.js \
  /path/to/root /path/to/sub /path/to/playwright-core/index.mjs /path/to/chrome-headless-shell >versioned.json
SEARCH_HISTORY_LOCALES=1 node benchmark/search-history/probe.mjs /path/to/installed/src/cli.js \
  /path/to/locale-root /path/to/locale-sub /path/to/playwright-core/index.mjs /path/to/chrome-headless-shell >locales.json
node benchmark/search-history/compare.mjs old-versioned.json new-versioned.json old-locales.json new-locales.json
```

[Compact comparison](results.json) records exact counts, order hashes and status. The browsers are real; the queries and navigation scenarios are controlled, not user logs.
