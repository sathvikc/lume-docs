# Static versus request-time documentation: feasibility

**Decision:** use static output for ordinary documentation. A request-time adapter can share the current model, but it is not a speed or freshness upgrade for frozen content. This is a research-only experiment, not a new CLI, config option, package export, cache, authorization service or production server. See the [architecture proposal](../../docs/design/RENDERING-MODES.md).

## Exact inputs

- Lume Docs 0.39.2, approved [adaae203](https://github.com/sathvikc/lume-docs/commit/adaae20331551069faf343f3fd0d32eb71b5ea49), tree `696b410b74debe7461b4d7db781f62df0666503a`, independently packed SHA256 `145631ff595040c474271e580af166a05b14c5fa50a9a7d3baeb1369eb977db0`. The production `src/index.js` SHA256 is `121ad708a5d740cedecd8cbd8ffc72a34dd93ad16ec3aa9b6061041fe5a8232f`.
- Existing exact upstream Lume SSR 0.7.2 [pin](../../vendor/ssr/provenance.json) and Lume.js 2.8.0 [seven-export subset](../../vendor/lume-js/provenance.json), no upstream changes, browser scripts or new dependencies.
- [Historical 403-page real Lume.js import](../../examples/lume-js-docs/README.md) from exact d03d08b and nine pinned releases, MIT licensed, ten independent version collections. Enable title/body/body-words search and copy in one archived collection for the probe; add canonical/site map using the reserved `docs.example.invalid` domain. Original Markdown and declared historical unavailable links are unchanged.
- [Japanese and Arabic Rust Book chapters](../search-history/README.md), exact pinned source and licenses, three page collections including the repeated Japanese title-mode control, with a reviewed equivalence between the actual translated chapters, Arabic copy and canonical/site map. The chapter import preserves source attribution and only makes previously documented relative-link adaptations.
- Actual own site, 17 pages, five assets, reviewed counter, source/download links, search and trusted demo CSP. The only fixture config edits set the declared deployment base and example canonical host. No downloaded source content or generated sites are committed.

Node 24.24.0; Chrome for Testing headless shell 156.0.8078.4 (archive SHA256 `c3e50596aef52c58f8fda3c6b3411c33d34c88b177b3ed1c2243359fd3b8ba20`); Playwright Core 1.64.1 and Axe 4.11.1 for scoped local verification.

## What runs

[Instrument](instrument.mjs) verifies the exact installed generator source hash and creates a separate research module **only in a disposable installed package**. It appends one export calling the existing private `prepare` and `layout` functions, and reuses the existing non-reading output emission code from the exact pinned source. No replacement template, parser, frontend library, vendor patch or source change is involved. The only emitter adaptation stores bytes in memory rather than staging files. The source hash intentionally stops the experiment if that internal layout/emitter changes; it is not a maintainable public API.

The SSG project runs the installed production CLI build and serves generated files through a fixed file map. A distinct SSR project receives only copied input sources and trusted config; it has **no generated output directory** before or after the proof. At startup the research module validates the entire graph, stores sanitized page trees and eager shared asset/search/redirect/404 bytes, and builds a map of request-time reading layout functions. No HTML reading pages are precomputed into the SSR project; each requested layout is called on demand. Search, aliases, assets and errors are eager shared output, not dynamically recomputed. The design validates the graph at startup, not per request; it does not fetch fresh content.

[Server](server.mjs) binds only to loopback and serves GET/HEAD from a known exact map. Request paths are decoded once after base/Host checks, dot/hidden/encoded-separator/malformed paths refuse, paths cannot select filesystem files outside the map, query and request headers do not select content, unknown valid routes return fixed generated 404 with actual status. Both modes serve equal content and content length/type with nosniff, identity or explicit gzip. Deliberate benchmark policy is no-store for all paths, with SSR private/no-store; no shared caching or authentication claimed. For request-time reading pages HEAD currently runs layout too for exact lengths. This is a trusted-source local adapter, not a production sandbox, TLS, deployment, rate limiting, access-control or adversarial concurrent filesystem service. It preserves the static HTML alias fallback; actual HTTP bookmark-preserving redirects remain a separate previously verified [host recipe](../http-redirects/README.md).

## Byte and behavior parity

[Proof](proof.json) compares every SHA256, including non-public output markers, from independent SSG output against the same shared model's rendering. Then it performs actual HTTP GET for every admitted file and compares status, content type/length and decoded body from both servers. The SSR server counts reading layout calls, including browser requests. Its source directory remains without an output tree. The rejected-request checks use raw HTTP paths rather than browser URL normalization.

| Fixture | Reading pages | Full output files exact | Actual admitted HTTP files exact |
| --- | ---: | ---: | ---: |
| Historical root | 403 | 474 | 472 |
| Historical project mount | 403 | 474 | 472 |
| Japanese/Arabic root | 3 | 19 | 17 |
| Japanese/Arabic project mount | 3 | 19 | 17 |
| Own root | 17 | 32 | 30 |
| Own project mount | 17 | 32 | 30 |
| **Total across fixtures** | **846** | **1,050** | **1,038** |

The two non-public marker files per fixture participate only in byte parity, not HTTP access. 24 selected gzip GET/HEAD comparisons produce identical body/encoded lengths (HEAD no body), including actual 404. 66 negative/unknown raw-path/method/Host controls per delivery mode return 404 without reflecting the supplied path/host. A synthetic query and Cookie/Authorization/forwarded-host sentinel per fixture have no effect on HTML and canonical origin. This does **not** prove an application with authorization is secure; there is no auth logic or private content in the prototype.

32 paired reading scenarios (64 actual navigations, JS on/off) compare article text, title, direction, language, canonical and script count. Actual search query, order/count/status, result-keyboard navigation and Back restore match in both modes across all six fixtures; 12 additional no-JS search lists stay complete. The paired query counts are 13 for `repeat()`, three for the Arabic query, and 38 for the own-site query, each at both mounts. Own-site counter works by keyboard/pointer with JavaScript on and stays at zero without it. Actual sandboxed frame CSP denies the controlled fetch before a request is made. No unexpected console/page errors or outside requests in these controls. Full output equality also keeps existing native language/version metadata, search scripts and optional enhancements exactly. Do not infer screen-reader conformance or physical-device results.

## Local cost, measured separately

[Performance receipt](performance.json): three fresh alternating mode pairs per historical base, one complete production static build per round, 20 fixed distributed routes from the real ordered manifest, three passes each (60 warm sequential requests per process) plus first request. Each pair compares every identity response SHA/length and URL; same loopback Node HTTP transport, no caching, same content. SSG reads the known local generated file per request; SSR obtains it by request-time layout; no static CDN, compression in this timing run, network latency injection, concurrency saturation, dedicated host or edge provider. Parent wall startup includes process creation/Node import; build time measured separately. CPU is sampled process usage, not wall time. RSS/heap are process snapshots, not peak or total host memory.

| Historical site | Root SSG | Root SSR | Project SSG | Project SSR |
| --- | ---: | ---: | ---: | ---: |
| Complete static build median (ms) | 10,482 | not required | 18,311 | not required |
| Process creation to ready median (ms) | 521 | 11,262 | 731 | 14,250 |
| RSS at ready median (MiB) | 44 | 264 | 45 | 264 |
| JS heap at ready median (MiB) | 9 | 111 | 9 | 115 |
| First request TTFB median (ms) | 21.53 | 37.05 | 25.80 | 60.59 |
| Warm TTFB median / p95 (ms) | 3.75 / 10.55 | 2.90 / 13.81 | 3.19 / 13.36 | 3.50 / 16.14 |
| Warm complete median / p95 (ms) | 3.91 / 10.81 | 3.17 / 14.56 | 3.38 / 15.19 | 3.60 / 16.70 |
| CPU used after ready (ms, median of 61 requests) | 128.9 | 216.7 | 112.4 | 280.2 |
| RSS after requests median (MiB) | 46 | 266 | 46 | 266 |

Each warm distribution pools 180 observations per variant and base (60 per process). These results are local timing observations, not INP, concurrent throughput, production cold starts or CDN speed. SSG spends its time during build, then serves files; SSR spends substantial startup time validating/storing the graph and still performs per-request layout. Warm root median is slightly lower for SSR against this local file-reading baseline, but tail and CPU cost increase. No general SSR speed advantage; static CDN hosting avoids the Node process entirely.

Deployment cost, exact regular-file sums rather than compressed upload or actual container size: root static output 6,233,370 B; project 6,475,322 B. The corresponding source inputs are 2,020,800/2,020,816 B, plus the installed runtime dependency tree 4,875,648 B (including 48,066 B experimental duplicate module, without Node binary, OS, package manager or additional adapter code). The simple experiment would thus require approximately 6.90 MB raw inputs+runtime, not merely the 2.02 MB Markdown. Shared eager output retained at startup is 1,288,136/1,326,360 B. SSR does not deploy prebuilt article HTML but moves preparation and memory to the server. Transfer of the produced public pages/selected gzip payloads is identical. No measured deployment fee, edge or hosted provider claim.

## Replay

Use the pinned historical and locale source recipes above to prepare new disposable root/subpath projects and an original approved 0.39.2 source checkout. Install the exact approved tarball into a separate consumer; this experiment must never be run against a real deployed or editable package install.

```sh
node benchmark/rendering-modes/instrument.mjs /tmp/consumer/node_modules/lume-docs
node benchmark/rendering-modes/prepare.mjs \
  /tmp/historical-root /tmp/historical-sub \
  /tmp/locales-root /tmp/locales-sub /path/to/approved-docs \
  /tmp/consumer/node_modules/lume-docs /tmp/mode-pair
node benchmark/rendering-modes/probe.mjs /tmp/mode-pair \
  /tmp/consumer/node_modules/lume-docs /tmp/playwright-core/index.mjs \
  /tmp/chrome-headless-shell /tmp/axe.min.js
node benchmark/rendering-modes/performance.mjs /tmp/mode-pair /tmp/consumer/node_modules/lume-docs
node benchmark/rendering-modes/browser-extra.mjs /tmp/mode-pair \
  /tmp/consumer/node_modules/lume-docs /tmp/playwright-core/index.mjs \
  /tmp/chrome-headless-shell /tmp/axe.min.js
```

Run timing separately from other benchmark work; local timing noise and host scheduling can still vary. The proof uses exact installed generator functions, not an approximate mock. Only the instrumented module exposes a private research function. It should be discarded with the fixture after the run. No current CLI or public TypeScript declaration exposes it.

An initial supplementary clipboard check timed out on the Arabic chapter because the fixture enabled copy on the second collection by array index (the Japanese title control), not on the intended Arabic collection. Inspection confirmed that control did not generate copy buttons on either delivery path. Select the declared Arabic language collection explicitly, regenerate both localized fixtures and repeat the proof; no generator fix or production behavior change. The historical timing fixture is unchanged.

[Supplementary final browser proof](browser-extra.json) passes after the fixture correction: 12 no-JS native heading bookmarks and actual 404 pages, four native version jumps and legacy HTML aliases, four native Japanese→Arabic translation links with reciprocal hreflang/RTL, eight native Clipboard activations with exact code text (controlled loopback browser permission), and 24 scoped Axe scans across reading/RTL/own counter host, both mounts, both delivery paths, 320/1280 px. Zero detected violations or incomplete findings; the corresponding rule-pass counts match. Axe injection bypasses CSP only in the scanner context; actual trusted-demo CSP is independently exercised without bypass. Navigation Timing raw samples are retained but one navigation per scan is not a performance benchmark. No physical browser, screen-reader, WCAG conformance or production-host claim.

All 123 existing tests pass and the unchanged own-site check/build succeeds at root and /lume-docs/ (17 pages, five assets). The production package source, declarations, browser vendor, dependencies, config and version remain unchanged. The only new packaged material is design documentation; research scripts and receipts are excluded by the existing npm files list. The independent review should decide whether a real server-target use case justifies the internal output-plan refactor and an optional adapter.

The final documented package remains 0.39.2, tar SHA256 `24b50c8e6d0fde076038491e7691f4c20bcf20c6a42af7a13cf71242bed66190`, 282,627 compressed bytes. Comparing independently installed packages (excluding the disposable instrumentation module on the benchmark side) shows only `docs/design/DECISIONS.md` and the new `docs/design/RENDERING-MODES.md` differ. Both final installed own-site checks/builds pass. [Default historical parity](default-parity.json) additionally builds the original unmodified historical configuration with each exact installed package and compares all 456 file hashes at each base: all 912 files match. Reproduce with `node benchmark/rendering-modes/default-parity.mjs /path/to/approved/src/cli.js /path/to/final/src/cli.js /tmp/historical-root /tmp/historical-sub`. No publication, deployment or runtime version change.

### Supplementary navigation readiness correction

An independent replay of the original harness at `4e5495a` failed on subpath historical SSG: line 38 checked `article.count()` immediately after the version-switch target URL, expected one but observed zero. The legacy alias check used the same instantaneous pattern at line 44. Three fresh local subpath replays of the **unchanged** original harness passed both modes, so the intermittent failure did not recur locally; the peer observation remains recorded alongside those [original replay receipts](browser-extra-original-replays.json). The complete original six-case [receipt](browser-extra.json) is also retained.

The corrected benchmark now waits for the exact target URL, DOM content readiness and a visible, single reading article after version, alias and translation navigation. It additionally performs a direct 200 visit to that exact target and compares the article HTML SHA256, title and canonical URL. This is a more reliable **and stronger** assertion: wrong navigation or content still fails. There is no production rendering change or claim that a runtime defect was fixed.

[Corrected full supplementary receipt](browser-extra-readiness.json): both modes at all six original fixtures, 12 native heading bookmarks and actual 404s, four version switches, four legacy aliases, four JA→AR translation links (all three navigation types now checked against their exact direct target contents), eight actual clipboard operations and 24 scoped Axe scans, zero detected violations/incomplete. The historical core proof, performance and original receipts are unchanged. This is a research-harness correction only; the packed package remains byte-identical.
