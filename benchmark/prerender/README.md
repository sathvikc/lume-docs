# Selective local startup prerender (0.41.0)

## Decision

Keep build-time static generation as the default. The optional Node API accepts `serve(config,cwd,{prerender:['/docs/']})`: exact generated reading routes, without the base, rendered once before binding. Others still use the same request-time renderer. The selected bytes are retained until close, while the validated graph remains available. No implicit caching, build artifacts, filesystem reads per request, new dependencies, client scripts, production host, authorization, freshness, CSR or revalidation. Search, assets, aliases and error pages already were prepared once. The CLI remains unchanged. This is **startup prerender**, not mixed build-time deployment.

The public implementation reuses the existing renderer and validated memory map, selecting a buffer or the existing render closure. Unknown routes, aliases, search paths, duplicate names, malformed option types and wildcards reject before binding. The explicit route list uses the same exact canonical spelling as the generated manifest; ordinary dotted routes remain valid. Request paths cannot trigger or add prerenders. Static output is unaffected. See [API](../../content/reference/api.md) and [server reference](../../docs/reference/serve.md).

## Inputs and method

Approved 0.40.1 [ee66089](https://github.com/sathvikc/lume-docs/commit/ee66089069ac7c8eb95ec503435477c41106de25), tree `163649ba24e0ca75768a37d7a357fb9f49ae2b2a`, packed SHA256 `25d82d25b69e49061a81e3b615c86182fb42507b98a172f9f6090dd65b09e2bb`. Prototype package (0.40.1 local only) measured SHA256 `bb35c432c8201fb954d781b11cf654ad101cbdbb93f99b4e7a5915924d8815a3`; final 0.41.0 tarball SHA256 `8b596a8d414ee40a12f924d523c1ea89eac0afe8e89a0174434958f0d16c8389`. The 117-file installed packages differ only final version and five Markdown files; source, declarations and vendor bytes identical. No upstream modifications.

The same licensed and pinned historical Lume.js 403-page import, both deployment bases; translated Japanese/Arabic Rust Book chapters and own 17-page site. See [previous sources and browser pins](../node-serve/README.md). Node24.24.0, Chrome for Testing156.0.8078.4 (archive SHA256 c3e50596aef52c58f8fda3c6b3411c33d34c88b177b3ed1c2243359fd3b8ba20), Playwright Core1.64.1, Axe4.11.1. No upstream sources or generated sites committed.

## Local repeated-route workload

Three rotated fresh process trials per mode per mount, same source generation and exact identity response hashes. Static uses previous local known-file-map server, request-time and prerender use actual installed public serve. The benchmark selects 10 evenly spaced manifest routes and 10 interposed unselected controls; each phase repeats its routes ten times, 100 requests, with a single keep-alive connection, no HTTP cache. Both Node serve variants read the benchmark manifest once to determine the selection; product does not read a static artifact. One warmup request precedes hot/cold phases. Report median startup wall (including process/import), RSS/heap snapshots at ready, median CPU consumed across trials, pooled 300 TTFB observations per phase per mode (median/nearest-rank p95). No exclusive host or throughput promise; small shared-host sample, fixed hot-first schedule.

| Metric | Root SSG | Root SSR | Root selected | Project SSG | Project SSR | Project selected |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ready wall (ms) | 231 | 5261 | 5189 | 258 | 5659 | 6085 |
| Ready RSS (MiB) | 44.3 | 267.9 | 261.5 | 44.4 | 258.6 | 268.5 |
| Ready JS heap (MiB) | 8.6 | 116.0 | 102.2 | 8.6 | 86.3 | 120.5 |
| Selected 100 requests CPU (ms) | 206.7 | 182.9 | 34.6 | 92.7 | 193.6 | 38.0 |
| Selected TTFB median/p95 (ms) | .934/5.910 | 1.247/4.065 | .271/1.145 | .712/3.755 | .975/3.595 | .283/1.134 |
| Unselected 100 requests CPU (ms) | 181.0 | 108.6 | 170.8 | 92.5 | 104.0 | 208.1 |
| Unselected TTFB median/p95 (ms) | .865/4.803 | .900/2.736 | 1.178/4.087 | .753/3.216 | .904/2.862 | 1.475/5.305 |

Selected 10 complete HTML buffers total 107,196 B root / 112,588 B project, in addition to the retained graph/shared data. Every sampled response URL/body length/hash matches across all variants and trials. Total 3,600 measured requests plus warmups. Per-mode raw receipts: [root static](perf-root-historical-ssg.json), [root SSR](perf-root-historical-ssr.json), [root selected](perf-root-historical-hybrid.json), [project static](perf-sub-historical-ssg.json), [project SSR](perf-sub-historical-ssr.json), [project selected](perf-sub-historical-hybrid.json).

Selected-route CPU falls by about 81%/80% against request-time, a meaningful reduction in repeated layout work. Unselected CPU/tails worsen in this small sample; the path still performs the same layout and the study does not establish the cause. Startup and RSS/heap vary considerably; selected buffers add exact known bytes, not a guaranteed RSS increment. No general speed, memory reduction, break-even, deployment-size or production hosting claim. Static file hosting avoids Node entirely; this opt-in is useful only when actually serving request-time pages and repeatedly visiting some known routes.

## Final installed correctness

[Full HTTP/browser proof](proof.json): six independent static and selected-startup fixtures, 846 reading pages, 1,050 generated files and all 1,038 public HTTP files exact body/status/length. The 12 hidden markers are not served. Known 14 plain-text content-type header differences from the old static research wrapper remain recorded. The request-time source-only fixtures contain no generated output. The legacy benchmark labels its mode "installed serve"; each request-time ready record identifies kind "hybrid" and exact selected routes. Checks retain GET/HEAD, query/Cookie/Authorization/Host isolation, path/method rejection, generated 404, no encoding change. Historical browser paths include both precomputed and on-demand reading articles; actual search keyboard selection/Back, JS-off list, native navigation, trusted counter and CSP checks all pass without unexpected console/network errors. 32 paired reading scenarios (64 navigations); [supplementary](browser-extra.json) 12 mount/variant configurations include actual version/alias/translation, bookmarks/404, clipboard and 24 scoped Axe checks with no detected violations or incomplete checks. No accessibility conformance claim.

[Default static parity](default-parity.json) compares exact installed 0.40.1 and 0.41.0: 456 files per historical mount byte-identical. [Enhanced public parity](prior-public-parity.json) compares earlier approved full HTTP receipts: 472 files per historical and 17 per locale mount exact public hashes/types/lengths/status. Both final own site check/builds pass, 17 pages and five assets each; own docs text naturally changed for this feature. The final installed [default CLI probes](installed-cli.json) match the six prepared static entries and produce no output. All [129 source tests](tests.txt), [six installed server regressions](installed-tests.txt), and [strict installed TypeScript 5.9.3/5.4.5 JS/TS and completion checks](types.txt) passed. The new server test selects a trailing-dot route plus the entry page and verifies complete output/HEAD parity and invalid selection/path controls. Final package 289,082 compressed bytes, no new dependency.

## Replay

Follow the [historical import](../../examples/lume-js-docs/README.md) and [localized chapter recipe](../search-history/README.md) for both bases and install the genuine final tarball into a separate consumer. Use the same prepared independent source-only and build fixture folders:

```sh
node benchmark/rendering-modes/prepare.mjs ROOT SUB JA_ROOT JA_SUB OWN PACKAGE WORK
LUME_DOCS_BENCH_PRERENDER=1 node benchmark/rendering-modes/probe.mjs WORK PACKAGE PLAYWRIGHT CHROME AXE
LUME_DOCS_BENCH_PRERENDER=1 node benchmark/rendering-modes/browser-extra.mjs WORK PACKAGE PLAYWRIGHT CHROME AXE
node benchmark/prerender/performance.mjs WORK PACKAGE
node benchmark/rendering-modes/default-parity.mjs OLD_CLI NEW_CLI ROOT SUB
node benchmark/node-serve/installed-cli.mjs WORK NEW_CLI
```

The performance script emits all rows in one JSON; saved receipts split its unchanged rows by mount and variant for readability. Run `npm test`, then repeat the installed regression and config-types fixtures using the previously documented package consumer procedure. No external host or deployment required.
