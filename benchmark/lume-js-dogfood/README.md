# Lume.js on the documentation site

The build-time renderer is still Lume SSR 0.7.2. This milestone moves the authored browser UI to the exact official Lume.js 2.8.0 runtime. Search uses state, bindings, effects and repeat to adopt existing static result rows. Code copy uses a Lume-bound inert template and native Clipboard API. The own counter uses the same pinned bundle in its hashed, sandboxed frame. Plain reading, native navigation/disclosures, redirects and preview polling do not need a browser UI engine. The author remains responsible for arbitrary trusted-demo code.

## Pinned packages and inputs

| Artifact | Identity |
| --- | --- |
| Docs 0.38.2 baseline | `4a77923b61887da530ce3b40de4a2864e429b256`, packed SHA256 `059b3733c1496f76f4266812e947dd84eb64a39f59d52f24af69ad8024b9a6bd` |
| Docs 0.39.0 candidate | `2b711ec1a7ca0a17a284d51a9df84a1f06405c1b`, packed SHA256 `88a599d1402f01cf5d2252dce3ddf556dab8d2757edb1a0b4fff98c249422138` |
| Official browser runtime | [Lume.js 2.8.0 pin, artifact and exact file hashes](../../vendor/lume-js/provenance.json) |
| Frozen historical docs | ten-version, 403-page [Lume.js import](../../examples/lume-js-docs/README.md) at d03d08b |
| Localized docs | [pinned Japanese/Arabic chapters and license](../search-history/README.md) |
| Own site | actual baseline and candidate source; the candidate contains new docs and two exact source/license downloads |

Packages are packed and installed independently. Node 24.24.0, sandboxed Chrome for Testing headless shell 156.0.8078.4 (archive SHA256 `c3e50596aef52c58f8fda3c6b3411c33d34c88b177b3ed1c2243359fd3b8ba20`), Playwright Core 1.64.1. TypeScript 5.9.3 strict NodeNext/Bundler checks passed against the installed candidate; both public declaration-file hashes equal `91294c6e4f66283c3b327eb99b508c70fd6594cada6e4b7508c5c8828783a9b0`. All 122 tests and both updated self-site checks/builds passed.

## Package and whole-site bytes

The package grows from 267,089 to 277,560 compressed bytes (+10,471 B); raw packaged files total 857,501 versus 883,734 B (+26,233 B). Build-time SSR vendor bytes are unchanged. Lume.js's unmodified browser bundle is 23,239 B raw and is emitted only for selected enhancements.

The [receipt](sizes.json) records all twelve site comparisons, exact changed paths, and individual JavaScript hashes and raw/compressed sizes. The following deltas are sums over independently compressed files (gzip level 6 and Brotli quality 4), not network traffic. Non-text assets are counted without compression.

| Real historical corpus | Root raw / gzip / Brotli delta | Subpath raw / gzip / Brotli delta |
| --- | ---: | ---: |
| Default, no search or copy | 0 / 0 / 0 B | 0 / 0 / 0 B |
| Search enabled | +34,592 / +12,912 / +13,312 B | +34,672 / +12,927 / +13,371 B |
| Search and code copy enabled | +179,981 / +67,196 / +67,071 B | +183,277 / +67,366 / +67,237 B |

Default output is byte-identical (456 files each mount). Search changes only 10 search HTML files, three generated app scripts and two added shared runtime/license files; all ordinary reading pages match. Copy's opt-in markup changes only enhanced reading pages, search and the optional scripts. The own-site size comparison also includes its new release note, example documentation and source downloads; it is not an isolated runtime cost.

## Actual clipboard and counter

The [browser receipt](functional.json) covers both package revisions, both mounts, 320/1280 CSS pixel widths. Actual secure loopback Clipboard.writeText (with test browser permission) returns the exact rendered code, including Unicode, after keyboard and pointer activation. The test opens code inside a closed disclosure and checks localized Arabic labels/direction. A controlled asynchronous Clipboard API replacement (not an OS clipboard measurement) verifies failure, delayed older completions, hidden code and untrusted programmatic clicks. No JavaScript or missing native visibility support leaves ordinary code selectable. Missing Lume.js runtime also preserves the candidate fallback.

The own counter responds to keyboard and pointer activation, resets, uses the existing restricted iframe policy, and its actual CSP denies a controlled resource fetch before it reaches the host. No-JavaScript leaves its starting value intact. No outside page requests or uncaught page errors on the measured paths.

## Replay

Create separate installed consumers from the above exact tarballs. Use the repository's previous ten-version and locale preparation recipes to create historical root/subpath and locale root/subpath sources. Keep the two Docs source checkouts. From this checkout:

```sh
node benchmark/lume-js-dogfood/prepare.mjs \
  /path/to/versioned-root /path/to/versioned-sub \
  /path/to/locale-root /path/to/locale-sub \
  /path/to/baseline-docs /path/to/candidate-docs \
  /path/to/baseline/node_modules/lume-docs/src/cli.js \
  /path/to/candidate/node_modules/lume-docs/src/cli.js \
  /tmp/lumejs-paired
node benchmark/lume-js-dogfood/sizes.mjs /tmp/lumejs-paired
node benchmark/lume-js-dogfood/functional.mjs /tmp/lumejs-paired \
  /path/to/playwright-core/index.mjs /path/to/chrome-headless-shell
```

The scripts modify only disposable outputs and source copies. A separate timing and transfer pass is needed to assess speed and actual browser bytes. No performance improvement or accessibility conformance claim is made from these first results.

## Route-level browser transfer, measured

A real local HTTP server sends the selected identity, gzip or Brotli encoding and cache headers. Fresh browser contexts load a route cold, then navigate to a second real route on the same origin. [All 12 route-group receipts](.) record Navigation and Resource Timing `decodedBodySize`, `encodedBodySize` and `transferSize` for each asset. The latter includes the browser's resource-timing overhead and can be zero for a cached script. These are real loopback browser observations, not production CDN bandwidth or latency promises.

Gzip script encoded-body totals per cold route at both mounts:

| Route | 0.38.2 | 0.39.0 |
| --- | ---: | ---: |
| Ordinary reading, JavaScript off | 0 B | 0 B |
| Title search | 1,777 B | 11,739 B |
| Body search | 1,889 B | 11,741 B |
| Body-words search | 2,266 B | 11,742 B |
| Localized body search | 1,930 B | 11,740 B |
| Code copy (actual `state` docs) | 1,012 B | 9,791 B |

The shared Lume.js script itself is 23,239 raw / 8,698 gzip / 8,922 Brotli (quality 4) bytes; the candidate title search app is 8,160 raw / 3,041 gzip / 3,093 Brotli bytes. Cross-mode navigation from title to body retains the shared runtime in browser cache: actual JS `transferSize` including overhead is 2,189→3,343 B. Moving between the actual copy-enabled state and effect pages yields zero JS `transferSize` for both packages. Default reading has no vendor request or additional HTML bytes. The own counter has no external JS request in either package, but embedding the exact bundle raises its own root HTML gzip body from 2,810 to 11,846 B (subpath 2,816→11,854 B); that includes updated example content and the inline script.

The actual [search-history receipt](history.json) repeats 32 versioned/localized cases, all 128 exact return/reload points and 28 keyboard-first focus cases, preserving prior query counts, order hashes and status. All 32 JavaScript-off static lists remain usable. No persisted BFCache event was observed. No query requests or URL/history-entry additions in the tested result flows.

The global distribution is a reproducible no-build baseline, not the smallest possible dependency: it contains unused exports, and cold enhanced pages bear a measurable cost. A separate exact-source, reproducible tree-shaken bundle experiment is warranted before changing artifact selection. It must preserve the upstream source pin, license, CSP, cache sharing, no-JS fallback and behavior; it must not patch the vendor or silently introduce a second runtime.

Replay one route group (for example `root-search`):

```sh
node benchmark/lume-js-dogfood/browser-performance.mjs /tmp/lumejs-paired \
  /path/to/playwright-core/index.mjs /path/to/chrome-headless-shell \
  /path/to/axe.min.js root-search transfer
```

Repeat with the case names in `cases.json`. Axe is only needed in the separate A11y mode. Search-history replay follows [the previous actual browser probe](../search-history/README.md), then [the prior receipt comparison](../ssr-dogfood/verify-history.mjs) with candidate-versioned and candidate-localized outputs.
