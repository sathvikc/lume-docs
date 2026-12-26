# Local request-time server: installed-package adoption

**Scope:** Lume Docs 0.40.0 implements optional `lume-docs serve [port]` and `serve(config, cwd, { port })`. Static build is still the default. The local adapter loads one validated source generation, renders known reading routes per request with the existing Lume SSR 0.7.2 renderer, and retains shared assets/search/redirect/error bytes. Existing optional Lume.js 2.8.0 UI is unchanged. No new dependency, browser runtime, arbitrary disk route, production public binding, authentication, live source, cache/revalidation, hybrid/CSR or deployment promise.

The [earlier research](../rendering-modes/README.md) used a disposable instrumented installed package to prove the design. This milestone exercises the **actual new packed public API and CLI**, not that instrumentation. The earlier research scripts and receipts remain replayable in their original mode at their pinned revision; a separate explicit benchmark mode starts the public adapter.

## Actual inputs and artifacts

- Approved predecessor 0.39.2 at [ae55d6d](https://github.com/sathvikc/lume-docs/commit/ae55d6d8423d23f1f807442c7e0b82aef8016616), package SHA256 `24b50c8e6d0fde076038491e7691f4c20bcf20c6a42af7a13cf71242bed66190`; earlier approved artifact at adaae203 SHA `145631ff595040c474271e580af166a05b14c5fa50a9a7d3baeb1369eb977db0` has identical generator/runtime and differs only in design docs. The disposable predecessor consumer used the latter; its CLI remains unmodified.
- Independently installed candidate package SHA256 `e040d7f82f784764f48218ee97e88b22efd1ba013450ed59331fdb6a28e91144`, 287,456 compressed tar bytes, before final evidence-only text. No changes to Lume SSR or Lume.js vendor artifact, dependency graph or browser program.
- Identical pinned real 403-page Lume.js ten-version import, both root and project deployments; see [pinned source recipe](../../examples/lume-js-docs/README.md). Enhanced fixture uses title/body/body-words search, copy in one archived collection, declared canonical/sitemap and old aliases. The original source/default config is also built unchanged.
- Same pinned licensed Japanese/Arabic Rust Book chapter sources and translated route correspondence, including the explicit Arabic copy feature and Japanese title control; see [locale preparation](../search-history/README.md). The own site contains actual 0.40.0 docs and its isolated counter, search and source downloads. No upstream text, generated output or node_modules is committed.

Node 24.24.0, Chrome for Testing headless shell 156.0.8078.4 (verified archive SHA256 `c3e50596aef52c58f8fda3c6b3411c33d34c88b177b3ed1c2243359fd3b8ba20`), Playwright Core 1.64.1, Axe 4.11.1. All work is on localhost in disposable inputs.

## Shared model and actual request behavior

The production refactor extracts the existing shared output emission into one internal function. Static build still renders/stages once. Request-time `serve` calls the same validation and asset preparation before binding; only known reading layouts are retained as closures. Each request picks an exact safe output key; it cannot choose a file or source path, invoke a hook or expose arbitrary project files. The Node adapter has explicit GET/HEAD/405+Allow, fixed 404 and 500 responses, private/no-store, nosniff and exact content lengths and MIME types. The generated search/demo/redirect CSP remains unchanged. It serves identity encoding only, with no shared cache, compression, public binding, source reload or private/authenticated page contract. See the [public reference](../../docs/reference/serve.md).

The four new local server/CLI regressions prove: no output directory or build markers created; actual emitted files and HEAD responses match build; invalid paths/Host/method/body handling; canonical and query/Cookie/Authorization/forwarded-header isolation; existing snapshot stays byte-identical after source, assets, author config or unrelated output changes; author page-link callbacks run only during preparation; valid unknown path uses the fixed generated404; an injected internal rendering error yields generic500 without source text; known renderer invokes on matching request, never at startup or on error/method; port validation and occupied bind failure; actual CLI invocation, disconnect recovery, idempotent shutdown. Source/config trust and synchronous rendering limitations stay explicit. These are not authentication, resource-exhaustion, production reverse-proxy or adversarial filesystem tests.

## Exact HTTP and browser proof

The [actual installed API receipt](proof.json) uses the reviewed earlier harness, with `LUME_DOCS_BENCH_PRODUCTION=1` selecting the public `serve()` wrapper. Static uses the previous simple local exact file-map server. Request-time source projects contain no prebuilt output before or after the proof. The static output's two hidden marker files are intentionally not admitted as request routes.

| Fixture | Reading pages | Built files | Public HTTP files with exact body/status |
| --- | ---: | ---: | ---: |
| Historical root | 403 | 474 | 472 |
| Historical project mount | 403 | 474 | 472 |
| Japanese/Arabic root | 3 | 19 | 17 |
| Japanese/Arabic project mount | 3 | 19 | 17 |
| Own site root | 17 | 32 | 30 |
| Own site project mount | 17 | 32 | 30 |
| **Total** | **846** | **1,050** | **1,038** |

All public HTTP response bodies match their generated file SHA256, status and lengths. Fourteen plain-text download/license responses have a documented MIME header variance from the earlier research static wrapper: it adds UTF-8 charset, while the production server follows the existing static preview mapping `text/plain`. No difference in body bytes, content type family or nosniff. The first replay exposed this variance, then the comparator was narrowed to recognize exactly that specific pair and preserve it in each receipt. No other type/length/encoding differences. Twenty-four selected HEAD/GET identity checks verify GET-equivalent lengths and bodyless HEAD, including real 404; requests advertising gzip explicitly return identical uncompressed payload (the server does not compress).

66 negative/unknown path/method/Host controls per mode, including POST: the earlier research static server returns generic404 for unsupported methods; installed serve returns specified405 with Allow. Fixed error pages are not required to match the older research adapter's error text. Valid missing path returns actual 404 and its generated bytes. Synthetic query/Cookie/Authorization/forwarded-host input has no effect on the public response or canonical origin.

Actual Chromium tests: 32 paired reading scenarios (64 navigations) with JavaScript on/off, exact article/title/direction/canonical/script-count parity, native search query order/count/status and keyboard result→Back retained in all six fixtures, 12 no-JS lists, counter keyboard/pointer/reset and blocked sandbox CSP fetch. No unexpected console/page errors or outside requests. Historical search has 13 matches, Arabic three, own-site 40 (actual updated docs content). The own docs changed naturally to document the new mode; the comparison is final static vs final request-time, not an assertion of old own-site text parity.

[Default static output](default-parity.json) from the original source config is byte-identical to the predecessor: 456 files each root and project mount. No changes to ordinary JS behavior or static deployment.

[Enhanced static output](enhanced-static-parity.json) also matches the predecessor, 474 files per historical mount and 19 per localized mount. The [supplementary browser receipt](browser-extra.json) covers 12 direct native heading bookmarks/404 checks, four version switches, four old aliases, four translation switches with exact target article hashes, eight clipboard operations and 24 scoped Axe scans (zero detected violations or incomplete checks; not a conformance claim).

[Installed CLI receipt](installed-cli.json): all six source-only fixtures start on an ephemeral loopback port, return the exact entry HTML and CSS, return actual404 for an unknown valid route, and create no output directory. [Strict installed type checks](types.txt) passed on TypeScript5.9.3 and5.4.5, NodeNext/Bundler, JS/TS and options completion. All 127 package regressions and both own-site static check/build mounts passed.

## Local cost comparison

[Raw timing and size observations](performance.json): three fresh alternating pairs per historical mount, one actual static build per trial. Each fresh server receives an initial request followed by 60 warm sequential identity requests (20 distributed real reading routes repeated three times). Exact URL and body SHA controls. Static is a simple local exact-file-map server, not a production CDN. Startup includes Node process/import, preparation and binding. Medians across three trials for process-level metrics; warm request median/nearest-rank p95 use the pooled 180 observations per mode and mount. Small shared-host sample, not a throughput or tail guarantee.

| Metric | Root static | Root request-time | Project static | Project request-time |
| --- | ---: | ---: | ---: | ---: |
| Full static build (ms) | 5,210 | n/a | 5,615 | n/a |
| Fresh server ready (ms) | 237 | 4,601 | 335 | 4,256 |
| Ready RSS (MiB) | 44 | 279 | 44 | 267 |
| Ready JS heap (MiB) | 9 | 106 | 9 | 115 |
| After requests RSS (MiB) | 47 | 281 | 46 | 270 |
| First TTFB (ms) | 13.99 | 16.17 | 10.65 | 15.06 |
| Warm TTFB median/p95 (ms) | 1.18/3.24 | 1.03/2.55 | 1.52/7.42 | 1.50/3.79 |
| Warm complete median/p95 (ms) | 1.30/3.55 | 1.18/2.84 | 1.62/7.53 | 1.62/3.92 |
| Process CPU after ready, 61 requests (ms) | 69.3 | 108.4 | 81.4 | 124.0 |

Static output regular file bytes: 6,233,370 root / 6,475,322 project. Source-only folder: 2,020,800 / 2,020,816 bytes; installed generator and dependency tree 4,858,765 regular bytes (1,668 files, excludes Node and OS). A source-only local server holds no prebuilt article output, but source plus generator is roughly 6.88 MB here; no deployment size victory. Request-time uses more startup CPU/memory and more request CPU despite slightly lower warm latency in parts of this local sample. Static work happens before deployment; SSR preparation occurs at service startup. No cache/revalidation, compression, CDN transfer, parallel throughput or public-host measurement. The adapter is a different local delivery strategy, not a speed upgrade. Keep static as the default.

## Replay

Use the pinned source preparation and browser dependency recipe in the [rendering-mode proof](../rendering-modes/README.md). Install the genuine packed candidate in a separate consumer (no instrumentation). Use fresh distinct work folders. For the following commands, paths indicate that installed package, the two historical and two locale fixtures, own checkout, the generated-work folder and provisioned browser tooling:

```sh
node benchmark/rendering-modes/prepare.mjs ROOT SUB JA_ROOT JA_SUB OWN PACKAGE WORK
LUME_DOCS_BENCH_PRODUCTION=1 node benchmark/rendering-modes/probe.mjs WORK PACKAGE PLAYWRIGHT CHROME AXE
LUME_DOCS_BENCH_PRODUCTION=1 node benchmark/rendering-modes/browser-extra.mjs WORK PACKAGE PLAYWRIGHT CHROME AXE
LUME_DOCS_BENCH_PRODUCTION=1 node benchmark/rendering-modes/performance.mjs WORK PACKAGE
node benchmark/rendering-modes/default-parity.mjs OLD_CLI NEW_CLI ROOT SUB
node benchmark/node-serve/enhanced-static-parity.mjs OLD_ENHANCED_WORK WORK
node benchmark/node-serve/installed-cli.mjs WORK NEW_CLI
```

Preserve the original research-mode and production-mode receipts separately. Run the package regression suite and installed config type fixture with the two TypeScript versions independently. No generated sites, installed browser dependencies or licensed third-party source copies are committed.

Final tarball SHA256 `f8045e8808e0ffb18eb0b889d06e95a96a736021f65a3adae2c848d2cf9c467f`, 288,182 compressed bytes. Installed file comparison (117 files each) changes only `docs/design/{ADOPTERS,DECISIONS,RENDERING-MODES}.md` and `docs/reference/README.md`, compared with the benchmark package. Final installed own-site static check/build at both mounts and all six actual CLI probes pass; [final CLI receipt](final-cli.json) matches the original receipt byte-for-byte.
