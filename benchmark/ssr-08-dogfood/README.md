# Adopt the approved Lume SSR 0.8.0 renderer

Lume Docs 0.41.1 updates its four-module build/server-rendering closure from the exact approved [Lume SSR 0.8.0](https://github.com/sathvikc/lume-ssr/tree/b94009949937201f5140b0eb110042f7ffd2b7d1), locally packed SHA256 `4d00ba9b4737983985febc8826357e9ca31f93b5868d53ad674337820e9923b4`. The previous SSR 0.7.2 and new artifact expose the same render/utils import closure. Only render.js differs; license, async, registration and utils hashes are identical. See [exact provenance](../../vendor/ssr/provenance.json). No new dependency, Lume.js/SSR upstream change, new browser JavaScript or generator option.

The upstream option accepts a viewport string or false; Docs deliberately keeps the existing responsive viewport. No actual full-screen/safe-area Docs adopter is known, and an arbitrary viewport override can make zoom/readability worse. The isolated reviewed demo retains its separate fixed viewport. Static remains default, optional request-time and selected startup prerender behavior unchanged. This is not a performance feature.

Baseline Docs 0.41.0 [d72518e](https://github.com/sathvikc/lume-docs/commit/d72518e0a03b6894605389af2fc2a1c2e8c0be58) package SHA256 `8b596a8d414ee40a12f924d523c1ea89eac0afe8e89a0174434958f0d16c8389`; candidate 0.41.1 package SHA256 `4129600c4e3a963f447a5eaa1693441df6d20423955cc70c75ebc82caf347b8e`, 289,549 compressed bytes (baseline289,082; +467). [Actual installed file comparison](pack-diff.json): 117 files each, exactly six changed: package version, release note, decision/search docs, SSR pin and renderer. All other package files, including browser programs, generator and TypeScript declaration, match byte-for-byte. Package dependencies unchanged. [129 tests](tests.txt), [six installed server tests including dotted routes, HEAD, path/security/selection](installed-tests.txt) and [strict installed TS5.9.3/5.4.5 JS/TS and completion](types.txt) pass. The source inputs and package before the cloud reconnect were lost; exact upstream/package hashes reproduced after reconnect before these tests.

The same pinned and licensed real historical and localized sources, both deployment bases, from [the previous installed study](../prerender/README.md); Node24.24.0, Chrome for Testing156.0.8078.4 archive SHA256 c3e50596aef52c58f8fda3c6b3411c33d34c88b177b3ed1c2243359fd3b8ba20, Playwright Core1.64.1 and Axe4.11.1. No third-party original source, generated site or local tooling artifacts are committed.

## Frozen static output and actual build cost

[Installed exact file comparisons and timing](static.json): 474 files at each historical enhanced mount, 19 at each localized mount, 32 at each own-site mount using identical final source prose for both packages. All 1,050 files, including hidden ownership files, byte-identical across pins. Root/project historical generated totals 6,233,370 / 6,475,322 B. The original unchanged historical config also matches [456 files per mount exactly](default-parity.json). Own-site release prose naturally changes from the previous checkout, not from the renderer.

Three alternating fresh-process build pairs per historical mount, same source and output hashes for every run; 25ms process sampling (not exact peak RSS), CPU ticks are sampled process user+system ticks. Shared host, small sample:

| Metric (median) | Root 0.41.0 | Root 0.41.1 | Project 0.41.0 | Project 0.41.1 |
| --- | ---: | ---: | ---: | ---: |
| Wall ms | 5964.7 | 5607.0 | 4947.4 | 5295.4 |
| CPU ticks | 827 | 809 | 711 | 759 |
| Sampled RSS KiB | 263728 | 264076 | 263276 | 266644 |

Mixed timings, no speed improvement established. Neither compressed browser transfer nor generated-file size changes for identical sources, because output bytes and browser programs are exact.

[Viewport proof](viewport.json): direct old/new renderer default byte parity for three synchronous/localized/async cases, actual Chromium preserves a synthetic quoted and ampersand-containing standalone viewport value and omission creates no tag. The new Docs API does not expose either override. In 16 independent installed own/localized root/project browser contexts (ordinary serve and selected startup prerender × JS on/off), generated entry bytes match static output and exactly one viewport meta tag contains the original `width=device-width, initial-scale=1.0`. No physical device/zoom conformance claim.

## Actual installed HTTP and browser parity

[Full proof](proof.json): six frozen real fixtures, 846 reading pages, 1,050 static files, all 1,038 public GET bodies/status/length exact for selected-startup and ordinary on-demand routes in the same server. The two hidden markers per fixture remain inaccessible; previous 14 documented plain-text MIME differences versus the local research static server remain. GET/HEAD, query/header/Host isolation and invalid path/method controls pass. 32 paired reading scenarios (64 actual navigations) with JS on/off; real search order/status and Back restoration, no-JS list, reviewed counter and rejected CSP fetch, no unexpected console/network errors. [Supplementary browser](browser-extra.json) covers 12 fixture/variant runs, actual alias, version/language switches, bookmark/404, copy and 24 scoped Axe checks without detected violations or incomplete checks. No accessibility conformance claim. [Default CLI](installed-cli.json): all six source-only projects return the exact entry and CSS and actual404, no generated output. Node API tests independently verify unselected/selected/dotted/HEAD and negative paths. No production host or rendering mode expansion.

## Watched editing

[Baseline](watch-baseline.json) then [candidate](watch-candidate.json) with the actual prior 403-page watch-scale recipe, both mounts, four edits per version, invalid link, removed target, stylesheet, config pause and restore. All 470 output files per mount match by sorted hash at initial/restored, four edited and stylesheet states. Invalid changes retain last valid output on both. Median save-to-rebuild root1,214→1,292ms, project1,654→1,729; save-to-verified-HTTP root1,229→1,308, project1,668→1,743. This is one ordered run per version, not a controlled latency study or evidence that the tiny renderer change caused the slowdown. No watch-speed claim.

## Replay

Pack/install the exact baseline and candidate in separate consumers. Use the [historic real-source recipe](../../examples/lume-js-docs/README.md) and [locale recipe](../search-history/README.md) for both bases. Reuse the actual separate source-only and static build fixtures:

```sh
node benchmark/rendering-modes/prepare.mjs ROOT SUB JA_ROOT JA_SUB OWN NEW_PACKAGE WORK
node benchmark/ssr-08-dogfood/compare.mjs WORK OLD_PACKAGE NEW_PACKAGE
node benchmark/rendering-modes/default-parity.mjs OLD_CLI NEW_CLI ROOT SUB
node benchmark/ssr-08-dogfood/viewport.mjs WORK OLD_PACKAGE NEW_PACKAGE PLAYWRIGHT CHROME
LUME_DOCS_BENCH_PRERENDER=1 node benchmark/rendering-modes/probe.mjs WORK NEW_PACKAGE PLAYWRIGHT CHROME AXE
LUME_DOCS_BENCH_PRERENDER=1 node benchmark/rendering-modes/browser-extra.mjs WORK NEW_PACKAGE PLAYWRIGHT CHROME AXE
node benchmark/node-serve/installed-cli.mjs WORK NEW_CLI
node benchmark/watch-scale/probe.mjs ROOT SUB OLD_CLI baseline.json baseline
node benchmark/watch-scale/probe.mjs ROOT SUB NEW_CLI candidate.json candidate
```

Run the installed type fixture and full regression suite as in the previous study. All proofs are loopback/local; no deployment or external service required.
