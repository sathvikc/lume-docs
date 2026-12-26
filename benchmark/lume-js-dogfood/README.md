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

## Interaction timing: this implementation is not ready

This measured first migration preserves functional output and reduces child moves, but regresses actual interaction latency and heap use. Three fresh contexts per version/mode/base, alternating order, six controlled query steps each, real Chrome at 320 CSS px. The timing receipts retain every query, actual ordered-list hash, same-node identity check, mutation counts, sampled CDP heap/task/script metrics and navigation timings.

Two-animation-frame elapsed median / nearest-rank p95 (milliseconds; browser-frame proxy, not INP):

| Mode | Root baseline → candidate | Subpath baseline → candidate |
| --- | ---: | ---: |
| Title | 18.0 / 40.8 → 25.4 / 58.2 | 16.2 / 31.3 → 23.2 / 56.6 |
| Body | 17.4 / 31.4 → 47.9 / 89.1 | 20.6 / 33.7 → 71.0 / 108.7 |
| Body-words | 16.5 / 55.5 → 57.4 / 104.1 | 20.6 / 25.0 → 51.4 / 99.8 |

For example, root title child-list mutation counts over six queries fall from 1,424 to 4; sampled post-query JS heap grows from 3.17 to 3.63 MB, and root body from 2.79 to 3.92 MB. The apparently faster synchronous input handler/forced-layout measurement is misleading because Lume.js schedules reactive updates separately. It does not mean the visible result update is faster. See [root](timing-root-search.json) and [subpath](timing-sub-search.json) receipts. No speed improvement is established.

**Blocking observation:** the [minimal reproduction](effect-batch-repro.mjs) using the exact vendored upstream 2.8.0 bundle shows an auto-tracked effect that writes an array inside a synchronous batch, while a subscriber reads the array, runs 100 times before the loop guard (initial run and one change: 200 effect calls, 201 subscriber reads, two console errors). See [exact observed output](effect-batch-repro.json). The result value is correct, which is why output parity alone missed this. The synchronous subscriber read enters the effect's tracking scope; an explicit watched source key is a possible application-level remedy. This is not yet an upstream defect claim. No vendor edits are warranted. Actual generated-page console confirmation and a targeted application-level correction/rebenchmark are needed before approval; the prior browser probes checked uncaught page errors, not console errors. Do not treat this checkpoint as production-ready or publish it.

The [actual console reproduction](console-repro.json) confirms the error on the generated candidate title-search page: one loop-guard console error on initial rendering, a second when typing `repeat()`, a third on Clear; baseline zero. Both show the correct count and neither emits an uncaught page error. The issue is confirmed as an application-level release blocker. A separate correction must use an explicitly watched source key and repeat these browser checks, not erase this historical negative receipt.

The first candidate's [full-process build receipt](build-performance.json), six alternating pairs on each base with search enabled, shows mixed whole-process elapsed medians: root 6,036→5,121 ms; subpath 4,848→6,170 ms. Sampled RSS medians root 271.4→264.2 MiB, subpath 274.4→258.2 MiB. These are 25 ms samples, not exact peak allocation; CPU ticks are sampled process ticks, not a hardware-cycle or cross-machine comparison. No build speed claim. The first watch probe used the existing already-search-configured fixture and failed even on baseline because it expected the latest title-only search page to include edited body text. That was a fixture mismatch, not a product defect; rerun the probe using the original imported configuration so it explicitly enables body search.

## 0.39.1 correction checkpoint

The application now uses explicit `Lume.watch(store, 'query', ...)` for the known query key, not auto-tracking around the synchronous batch. The pinned upstream bundle is unchanged. The regression test exercises the same exact-runtime subscription pattern: two watched calls and three reads (including initial delivery), no warnings, correct result. All 123 tests and both own-site build/check mounts pass.

The [corrected actual Chrome console receipt](console-fixed.json) verifies baseline and corrected installed title-search page, initial render, typing and Clear: zero console warnings/errors and zero uncaught page errors; counts match. The corrected installed package used for that receipt SHA256 is `891153e1af5aa1c5d0a12ea73af9b11593fbf225be0b9801de696a2437b37cad`. This is a correctness checkpoint; the comprehensive corrected performance, transfer, scale and accessibility reruns are separate. The earlier failed timing receipts remain historical and must not be conflated with 0.39.1.

### Corrected 0.39.1 search timing and output (first rerun)

The [root](fixed-timing-root-search.json) and [subpath](fixed-timing-sub-search.json) repeats use the exact same six query sequences and three alternating context pairs. Every ordered list/hash, count, status and underlying row identity match the baseline. The updated probe asserts zero console warnings/errors as well as zero uncaught page errors and outside requests.

| Mode | Root baseline → corrected median / p95 (ms) | Subpath baseline → corrected median / p95 (ms) |
| --- | ---: | ---: |
| Title | 18.2 / 25.0 → 16.2 / 31.2 | 19.0 / 46.9 → 18.1 / 28.8 |
| Body | 17.6 / 37.1 → 21.7 / 61.0 | 16.4 / 56.4 → 21.0 / 26.3 |
| Body-words | 17.9 / 39.9 → 18.8 / 45.4 | 17.1 / 31.5 → 18.8 / 72.2 |

The loop-guard cost is gone, but corrections do not establish a universal speedup. Root title sampled post-query JS heap falls 3.18→2.47 MB, whereas body and words increase to 3.86–3.88 MB from 2.69–2.84 MB. Subpath trends are similar. Counted child moves remain 1,424→4 (title), 2,864→606 (body) and 2,832→608 (words). Initial load and task/CPU samples are mixed. This is a local two-frame proxy, not INP or a physical-phone measurement.

The corrected site rerun [functional receipt](fixed-functional.json) again passes both packages' native and controlled clipboard, keyboard, CSP and default fallback tests. [Corrected sizes](fixed-sizes.json): both 456-file default historical sites are still byte-identical; search-only whole-site raw/gzip/Brotli deltas root +35,267/+13,276/+13,656 B, subpath +35,347/+13,291/+13,715 B. Search plus copy root +180,656/+67,560/+67,415 B, subpath +183,952/+67,730/+67,581 B. The small correction adds only documented query-watch app code and release-note content; the exact upstream browser runtime is unchanged.

Use `refresh-candidate.mjs` to rebuild the same paired fixture input with the corrected installed CLI, then run `browser-performance.mjs ... root-search timing` and `sub-search timing`. The new `history-probe.mjs` is the previous browser probe with an added console assertion; historical script and receipts are unchanged.

### Corrected route transfer, history and accessibility rerun

The corrected installed package is 278,126 B compressed / 885,157 B raw versus baseline 267,089 / 857,501 B. The unchanged public declaration hash and strict TypeScript 5.9.3 NodeNext/Bundler consumer checks pass again. Its SSR build-time vendor and exact browser vendor hashes remain unchanged from the first migration. Benchmark-only files are excluded from the package.

All twelve corrected `fixed-transfer-*.json` groups were rerun with zero outside requests, console warnings/errors and page errors on both cold and warm routes. This is actual loopback Resource Timing with known encoding/cache headers, distinct from whole-site offline compression. Both mounts yield the following corrected gzip cold script bodies:

| Route | Baseline | Corrected |
| --- | ---: | ---: |
| Default reading (JS off) | 0 | 0 |
| Title search | 1,777 B | 11,861 B |
| Body search | 1,889 B | 11,862 B |
| Body-words search | 2,266 B | 11,863 B |
| Localized body search | 1,930 B | 11,862 B |
| Copy-enabled reading page | 1,012 B | 9,791 B |

Warm title→body actual browser JS transfer (including Resource Timing overhead) is 2,189→3,464 B; shared Lume runtime is cached. Warm cross-copy remains zero on both. The full global distribution remains a material cold enhancement cost; an exact-source tree-shaken experiment belongs to the next step, not a claim about this implementation.

The [corrected history receipt](fixed-history.json) passes all 32 actual scenarios with the added console assertion: exact prior counts, order hashes, status, 128 restorations, 28 keyboard-first cases and all 32 JS-off lists. Zero persisted BFCache observations; no physical browser or CDN claim.

Axe Core 4.11.1 scans the actual baseline and corrected installed pages (search, localized RTL search, clipboard fixture and own counter host) at both bases, 320/1280 CSS pixels, light/dark: 64 scans, zero detected violations or incomplete findings on the selected WCAG 2.0/2.1 A/AA tags. 752 baseline and 748 candidate rule-pass instances; applicability can vary. The scanner is injected with CSP bypass only for scanning, and this is not screen-reader/physical-device/WCAG conformance certification. The real CSP tests are separate and enforce CSP. The opaque iframe's behavior is independently checked by keyboard/pointer and its blocked-fetch test.

Replay corrected browser transfer or Axe mode with the same browser-performance script, selector and `transfer` or `a11y`. The `fixed-axe-*.json` files retain individual scans.

### Corrected build and watched edits

[Six alternating full-process build pairs per base](fixed-build-performance.json), with the real selected title/body/words search configuration, Node 24.24.0. Median wall time root 5,365→5,556 ms, subpath 4,992→4,972 ms. Sampled RSS median root 264.1→270.7 MiB, subpath 269.9→273.9 MiB; sampled CPU ticks root 768.5→739.5, subpath 699→728.5. Timing ranges overlap, and this is process-level shared-machine observation, not SSR-only speed or peak RSS. No material generator speed improvement established.

The existing [watch-scale probe](../watch-scale/README.md) ran against the same original imported configuration with body search and a reviewed stylesheet opt-in. Four actual saves per base plus invalid link, renamed heading, repair, CSS and config controls. Median save-to-rebuild root 2,327→1,498 ms; subpath 1,353→1,639 ms (mixed). Median save-to-verified-HTTP root 2,369→1,522 ms; subpath 1,385→1,691 ms. Both revisions retain last-good output on invalid changes, invalidate a renamed target correctly, update valid search/source/CSS, pause when config changes, and restore their exact own initial output hash. Candidate 470 vs baseline 468 files because the two shared browser runtime/license files are intentional. This is not a cross-version byte-equality or timing-guarantee claim. [Baseline](fixed-watch-baseline.json) and [corrected](fixed-watch-candidate.json) receipts record all samples.

Replay the paired build script with the prepared fixture directory and both installed CLI paths. For watch, give the **original imported historical root/subpath directories**, before the three-mode search fixture rewrite, to the existing watch-scale probe. It explicitly enables body indexing so the edited prose can be verified in the actual search page. This fixes the earlier baseline fixture mismatch; no watcher implementation change.

### Large real search stress: domain-root title lists

The corpus is the previous [pinned Python 3.13.0 and 3.14.0 HTML archive search projection](../search-scale/README.md), not fabricated repeated rows. Across 968 selected pages and two title lists, actual corrected browser checks retain all 5,653 and 6,077 existing list nodes, exact ordered matches/status and zero console/page errors. Three fresh contexts per version/list, alternating order, six queries each. The [raw root-title receipt](fixed-scale-root-title.json) contains every sample.

| Python title list | Baseline → corrected two-frame median / nearest-rank p95 | Child-list additions/removals over six queries | Sampled post-query JS heap |
| --- | ---: | ---: | ---: |
| 3.13.0 (5,653 rows) | 51.7 / 682.6 → 28.5 / 626.2 ms | 22,612 → 8 | 4.06 → 4.91 MB |
| 3.14.0 (6,077 rows) | 75.9 / 382.2 → 59.2 / 525.6 ms | 24,308 → 12 | 3.45 → 5.17 MB |

The medians and mutation counts improve substantially; one p95 gets worse and heap rises. With 18 steps per mode/version, nearest-rank p95 is the largest observed sample. These local timings do not establish a tail-latency or overall speed win. The sample is JS heap, not total browser/process memory. The complete raw receipt also records initial page timing and script/task/layout counters.

### Complete large-corpus stress: subpath title and prose guide modes

The remaining [subpath title](fixed-scale-project-title.json), [root body guides](fixed-scale-root-body-guides.json) and [subpath body-words guides](fixed-scale-project-body-words-guides.json) repeat the same pinned real projections and actual query sequences. The two complete title collections contain 968 pages across two releases; the two body guide collections contain 111 actual pages and 772/820 indexed entries. The selected guide categories are the same prior search-scale recipe; no invented duplication. Across all four scale fixtures there are 48 fresh browser contexts (24 baseline, 24 corrected), 288 measured query steps, 144 paired exact ordered-result/status comparisons, with all original nodes retained and zero console/page errors or outside requests. The probes intentionally use JavaScript event dispatch to measure handler/frame work; actual trusted keyboard/pointer navigation and history are tested separately.

| Mode and list | Rows | Baseline → corrected two-frame median / p95 (ms) | Sampled JS heap (MB) | Child-list additions/removals |
| --- | ---: | ---: | ---: | ---: |
| Subpath title 3.13 | 5,653 | 64.6 / 420.3 → 49.0 / 698.8 | 3.36 → 4.96 | 22,612 → 8 |
| Subpath title 3.14 | 6,077 | 73.6 / 525.8 → 42.8 / 497.0 | 3.46 → 5.20 | 24,308 → 12 |
| Root body 3.13 | 772 | 24.9 / 76.0 → 30.0 / 110.1 | 6.26 → 6.12 | 9,264 → 1,640 |
| Root body 3.14 | 820 | 26.9 / 107.2 → 31.8 / 57.9 | 7.19 → 8.24 | 9,840 → 1,764 |
| Subpath words 3.13 | 772 | 23.3 / 73.2 → 29.2 / 78.7 | 6.22 → 6.22 | 9,264 → 1,640 |
| Subpath words 3.14 | 820 | 29.1 / 87.6 → 33.6 / 128.3 | 7.12 → 7.55 | 9,840 → 1,764 |

Together with the root-title receipt, all four large title median measurements improve, but only two of four p95 values improve. The body/word guide medians worsen in all four cases, with mixed p95 and heap. The corrected Lume.js engine avoids most child-list additions/removals without an across-the-board user-perceived speed win. That is a useful stress-test result, not an assertion that one implementation always beats another.

Replay with the same pinned archives/author-side projection (see [previous Python source instructions](../search-scale/README.md)), then:

```sh
node benchmark/lume-js-dogfood/prepare-scale.mjs /path/to/python-projection \
  /path/to/baseline/node_modules/lume-docs/src/cli.js \
  /path/to/corrected/node_modules/lume-docs/src/cli.js /tmp/lumejs-scale
node benchmark/lume-js-dogfood/browser-performance.mjs /tmp/lumejs-scale \
  /path/to/playwright-core/index.mjs /path/to/chrome-headless-shell \
  /path/to/axe.min.js root-title timing
```

Repeat with `project-title`, `root-body-guides`, `project-body-words-guides`. The scale preparation script accepts individual case names after its output path for independent runs. Full-site compressed size and actual cache-aware route transfer are measured on the 403-page real Lume.js corpus above; scale traces additionally contain identity-encoded navigation/resource and initial readiness data, not separate Python full-site compression or CDN timing.

## Decision after corrected benchmark

The dogfooding migration is functionally verified and fully preserves the JavaScript-free default. The exact upstream bundle and genuine keyed-list management offer a clear architectural benefit, but optional cold transfer increases materially, and performance results are mixed after removing the effect loop. Keep the release unmerged/unpublished for independent review. Before adding rendering modes, assess a smaller reproducible shared build from exact upstream sources and an application-level no-op update guard with the same real fixtures. Do not patch Lume.js or replace it with a handwritten reactive engine. The separately recorded effect/subscriber reproduction is an upstream API/design question, not permission to modify the upstream library.

Final documented 0.39.1 package SHA256 `24606177753cd1f25aa10c3affee089fe220cdd075daa55231314ade9bd6f3b6`, 278,672 B compressed. The evidence-tested 0.39.1 artifact remains `891153e1af5aa1c5d0a12ea73af9b11593fbf225be0b9801de696a2437b37cad`. The two independently installed directories differ only in the packed `docs/design/ADOPTERS.md` evidence summary; all runtime, public types and content bytes match. Final installed candidate check/build passed on both updated own-site mounts. Benchmark files are excluded from the package. No tagging, publishing or deployment.
