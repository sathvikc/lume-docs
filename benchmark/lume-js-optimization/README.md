# Smaller shared Lume.js runtime

The preceding 0.39.1 [dogfood benchmark](../lume-js-dogfood/README.md) stays frozen. This pass keeps actual Lume.js bindings and repeat; it does not compile application code to a different runtime.

## Reproduce the runtime

The exact Lume.js 2.8.0 registry source and original global distribution are identified in [provenance](../../vendor/lume-js/provenance.json). Only seven used exports are bundled: state, batch, bindDom, watch, repeat, on and stringAttr. A maintainer can reproduce it separately from normal site builds:

```sh
mkdir /tmp/lume-ui-tools
cd /tmp/lume-ui-tools
npm pack lume-js@2.8.0 --ignore-scripts
npm install --ignore-scripts --save-exact esbuild@0.27.0
cd /path/to/lume-docs
node scripts/build-lume-ui.mjs /tmp/lume-ui-tools/lume-js-2.8.0.tgz \
  /tmp/lume-ui-tools/node_modules/esbuild/lib/main.js /tmp/rebuilt-lume.js
cmp /tmp/rebuilt-lume.js vendor/lume-js/lume.global.js
```

The script refuses the wrong tarball, upstream bundle/license hashes and bundler version. Two separately extracted runs matched the committed generated script SHA256. Node 24.24.0, Linux x64, esbuild 0.27.0. The npm lock recorded esbuild package integrity `sha512-jd0f4NHbD6cALCyGElNpGAOtWxSq46l9X/sWB0Nzd5er4Kz2YTm+Vl0qKFT9KUJvD8+fiO8AvoHhFvEatfVixA==` and Linux x64 platform binary package integrity `sha512-1hBWx4OUJE2cab++aVZ7pObD6s+DK4mPGpemtnAORBvb5l/g5xFGk0vc0PjSkrDs0XaXj9yyob3d14XqvnQ4gw==`. These are development tools, not additional package dependencies. The output is a classic script exposing only those seven functions; it is not the full upstream global distribution, and should not be used as a general Lume.js standalone bundle.

The exact full upstream source and published readable ESM distribution were compared with an identical minimal export entry. Before the final license banner the direct source bundle was 12,748 bytes (5,241 gzip / 5,363 Brotli quality 4), the readable ESM-based bundle 13,483 (5,565 / 5,686), versus the original full global script 23,239 (8,698 / 8,922). Direct registry source was selected. The final banner is included in subsequent measured sizes.

## Initial combined candidate (guard not shipped)

The following receipts freeze the original bundled-runtime-plus-search-guard candidate. They do not describe the released branch unchanged; the accepted final bundle-only implementation is recorded separately below. The exact guard source diff against 0.39.1 is in [combined-guard.patch](combined-guard.patch).

### Installed packages and whole-site output

The immediate comparator is 0.39.1 at `335ce4dffed6ae5f77e913afd5dbc119f276432b` (packed SHA256 `24606177753cd1f25aa10c3affee089fe220cdd075daa55231314ade9bd6f3b6`). The earlier non-Lume.js baseline is 0.38.2 at `4a77923b61887da530ce3b40de4a2864e429b256` (packed SHA256 `059b3733c1496f76f4266812e947dd84eb64a39f59d52f24af69ad8024b9a6bd`). The measured candidate 0.39.2 tarball before the final evidence text is `38a04ea56e44983d454d6b88a1af60a5e6f67264730c7fedd5a299eddbb76b4f`. All three were independently installed. The original frozen 403-page Lume.js site, ten version collections, exact Japanese/Arabic Rust Book sources and own-site examples use the [previous input recipe](../lume-js-dogfood/README.md). The real 968-page Python corpus uses the [same two verified archives](../search-scale/README.md), not synthetic duplication.

The measured shared browser artifact is 23,239→12,820 raw bytes, 8,698→5,289 gzip and 8,922→5,408 Brotli (quality 4). These are 44.8%, 39.2% and 39.4% reductions. The license is unchanged. The build-time SSR vendor and normal generator dependencies are unchanged.

| Packed artifact | Compressed tar bytes | Sum of included raw file bytes |
| --- | ---: | ---: |
| 0.38.2 | 267,089 | 857,501 |
| 0.39.1 | 278,672 | 886,686 |
| 0.39.2 tested | 275,464 | 877,144 |

The [whole-site comparison](current-sizes.json) compares SHA256 per file, sums offline gzip level 6 and Brotli quality 4 per text file, and counts non-text assets unchanged. It is not actual CDN bandwidth.

| Frozen historical configuration, both mounts | 0.39.1 → 0.39.2 file count | Raw / gzip / Brotli delta |
| --- | --- | --- |
| Search/copy disabled | 456→456, byte-identical | 0 / 0 / 0 B |
| Search enabled | 471→471 | −9,705 / −3,171 / −3,271 B |
| Search and copy enabled | 473→473 | −9,705 / −3,171 / −3,271 B |
| Localized search | 16→16 | −9,705 / −3,170 / −3,272 B |
| Localized clipboard fixture | 10→10 | −10,419 / −3,409 / −3,514 B |

Search and search+copy change just four scripts, not any HTML. The localized search changes its three localized scripts and the vendor. Clipboard changes only the vendor. Own-site root and subpath each keep 31 files; eight change because the counter's downloaded source and runtime, inline frame and release documentation are updated. Root own-site offline total decreases 32,878 raw/10,190 gzip/10,531 Brotli bytes, subpath 32,868/10,187/10,501. Do not compare own-site totals as a pure library cost because the content changes too.

## Actual browser behavior and transfer

Chrome for Testing headless shell 156.0.8078.4, archive SHA256 `c3e50596aef52c58f8fda3c6b3411c33d34c88b177b3ed1c2243359fd3b8ba20`, Playwright Core 1.64.1. Same loopback compression/cache protocol as before, zero browser console/page errors and outside requests for all twelve route groups in identity, gzip and Brotli modes.

| Cold route, gzip encoded script bodies | 0.38.2 (historical receipt) | 0.39.1 (current run) | 0.39.2 (current run) |
| --- | ---: | ---: | ---: |
| Ordinary reading, JS off | 0 | 0 | 0 |
| Title search | 1,777 | 11,861 | 8,531 |
| Body search | 1,889 | 11,862 | 8,532 |
| Body-words search | 2,266 | 11,863 | 8,534 |
| Arabic localized body | 1,930 | 11,862 | 8,532 |
| Copy-enabled reading | 1,012 | 9,791 | 6,382 |

The script remains a substantial extra cold cost relative to pre-dogfood 0.38.2; the smaller runtime is not equivalent to removing Lume.js. Warm title→body actual JS transfer including resource-timing overhead rises 3,464→3,543 B because the shared Lume.js asset is cached and the app guard is slightly larger. Warm cross-copy transfer remains zero. The inline counter has zero external JS request; its own root page gzip moves 11,846→8,272 B, including altered page prose. Raw receipts: `transfer-*.json`.

[Functional](functional.json) repeats native Clipboard (local test permission), keyboard, pointer, Unicode code, Arabic status, closed disclosure, controlled delayed completion/failure, untrusted event refusal, missing visibility and missing runtime fallback, counter reset and denied CSP fetch at 320/1280 and both mounts. The no-JS content remains usable. [History](history.json) passes the same 32 actual scenarios, 128 restored states and 28 keyboard cases with exact earlier count, status and order hashes, 32 static lists and zero observed persisted BFCache events. [No-op probe](noop.json): 12 actual route/version contexts, 42 steps per revision with case, whitespace, fullwidth normalization and repeated zero-result controls. All result node identities/order/count/status match. Both revisions already avoid actual DOM mutations across 24 equivalent-query steps; the candidate also skips sending identical ranked arrays to repeat. Over all steps, hidden attribute mutations reduce 5,474→4,272, child-list moves remain 1,704. This is a behavioral proof, not timing or a count of private library operations.

Axe 4.11.1: 64 scoped checks at both bases, 320/1280, light/dark, current and candidate, zero detected violations/incomplete results under the selected WCAG tags. Axe is injected with CSP bypass only for scanning. Actual CSP is tested separately. No physical device, screen-reader, WCAG conformance, real internet or CDN claim. Raw scans: `axe-*.json`. Both own-site check/build mounts pass with 17 pages, five assets. Strict installed TypeScript 5.9.3 and 5.4.5 NodeNext/Bundler JS and TS fixtures and completions passed; all three declaration SHA256s remain `91294c6e4f66283c3b327eb99b508c70fd6594cada6e4b7508c5c8828783a9b0`.

### Three-way fresh timing and scale receipts

The three installed revisions were rotated in each repeated run: 0.38.2 (`prior`), 0.39.1 (`baseline`), combined proposal (`candidate`). Three fresh contexts per variant and scope, six identical query steps, 320 CSS px. The 14 scopes across 403 pages and 968/111-page Python fixtures yield 126 contexts and 756 observations, with 18 samples per scope/revision. Every compared ordered href/hidden list, node identity, count and status matched, with zero console warnings/errors, uncaught page errors or outside requests. Median is the usual midpoint; nearest-rank p95 of 18 is the maximum. Two frames are a proxy, not INP, and heap/task/script durations are browser CDP samples.

See [aggregate](summary-combined.json) and raw `timing-*.json` files. Medium title/body/words results were mixed. Large-title subpath p95 worsened 509→820 ms (3.14) and 446→698 ms (3.13) despite fewer hidden assignments. This does not prove the guard caused the tail difference. No broad latency win justified the added code.

[Large-site hashes](current-scale-sizes.json) match every generated file except the shared vendor and selected search script: 982 files per full-title mount and 125 per guide mount. Raw delta −10,181 B, gzip −3,330 (words −3,329); Brotli −3,432 to −3,434 B. [Actual scale transfer](scale-transfer.json) has 72 navigation observations across the three installed revisions, four configurations, both Python collections and all three encodings with no errors. At cold gzip, the root 3.14 title HTML is 101,790/101,828/101,828 B and script 1,777/11,861/8,531 B; guide body HTML 316,294/316,334/316,334 B, script 1,889/11,862/8,532 B. The shared runtime is cached for the second collection.

[Full-process build](build-performance.json), six alternating paired builds per mount: root elapsed median 6,935→6,047 ms, subpath 6,099→7,079 ms. Sampled RSS median root 270.6→266.7 MiB, sub 259.4→262.9; sampled CPU ticks 854.5→832 and 819→922.5. Timing is mixed, not a generator improvement. [Current](watch-current.json) and [combined](watch-candidate.json) watched edits retain all 470 outputs on invalid input, update actual page/index and theme, invalidate renamed target, pause on config change and restore their own exact initial hashes; save-to-rebuild median root 1,786→1,996 ms and subpath 2,716→2,849 ms. These are sampled local timings, not a speed guarantee.

### Isolate bundle and guard

The [diagnostic recipe](isolate-bundle.mjs) copies the exact already-generated combined fixture and replaces **only** the search app script with the exact 0.39.1 script. That role is called `prior` in `isolate-*.json` (now bundle-only, not version 0.38.2), `baseline` is untouched 0.39.1 and `candidate` is the combined guard. All search HTML, license and non-app assets are unchanged between the two smaller-bundle variants; their shared runtime is identical. This is a generated-output diagnostic, not an independently installed final package.

The same rotated three-way browser timing and exact result checks were used. During the 19:21 UTC onward sub-title/guide/A/A diagnostic, another cloud task began restoring a game checkout for recording; contention is possible. The earlier medium/root-title diagnostics preceded that work. Do not infer causality or tail guarantees from these noisy observations.

The isolated [aggregate](summary-isolated.json) shows no consistent guard advantage in script CPU or actual frame proxy. Representative median / maximum (ms), same result correctness:

| Scope | Full global, current app | Smaller bundle, current app | Smaller bundle plus guard |
| --- | ---: | ---: | ---: |
| Root medium title | 20.5 / 41.5 | 20.9 / 35.0 | 21.2 / 46.7 |
| Root medium body | 20.2 / 48.9 | 17.5 / 59.4 | 22.5 / 36.6 |
| Root medium words | 21.9 / 34.4 | 19.3 / 42.8 | 23.1 / 39.1 |
| Subpath medium title | 22.6 / 48.3 | 22.1 / 32.3 | 16.6 / 24.4 |
| Subpath medium body | 18.7 / 41.3 | 21.3 / 38.8 | 21.7 / 177.1 |
| Subpath medium words | 22.2 / 32.0 | 21.0 / 30.0 | 22.4 / 32.1 |
| Root Python title 3.14 | 32.9 / 297.7 | 29.3 / 541.8 | 36.6 / 415.5 |
| Root Python title 3.13 | 37.8 / 673.8 | 33.5 / 393.4 | 29.0 / 709.3 |
| Potentially contended subpath title 3.14 | 37.0 / 375.4 | 55.9 / 482.0 | 53.0 / 1,003.9 |
| Potentially contended subpath title 3.13 | 45.2 / 384.0 | 49.3 / 615.1 | 36.6 / 460.6 |
| Potentially contended root guide body 3.14 | 32.4 / 107.0 | 24.4 / 53.0 | 25.7 / 66.7 |
| Potentially contended root guide body 3.13 | 31.1 / 49.7 | 32.1 / 65.7 | 32.8 / 56.6 |
| Potentially contended subpath guide words 3.14 | 22.9 / 65.1 | 26.3 / 64.1 | 23.5 / 63.7 |
| Potentially contended subpath guide words 3.13 | 30.1 / 63.7 | 29.5 / 52.1 | 24.2 / 62.6 |

An identical-output A/A control copied the full-global current app and runtime into both `baseline` and `candidate` roles. In the same possibly contended period, observed 3.14 maximum 766.1 versus 380.6 ms and 3.13 maximum 620.4 versus 419.0 ms. The two roles serve precisely the same files, so such variation cannot be attributed to a code change. See [A/A receipt](isolate-aa-project-title.json).

**Decision:** reject the search guard. Its reductions in actual attribute writes are real, but not sufficient evidence of end-to-end benefit; it adds code and warm app transfer. Restore the exact previous search app output and keep only the measurable smaller library asset. No upstream modification, feature removal, new config, alternate DOM renderer or speed claim.

## Final bundle-only implementation

The installed candidate before final evidence text is `3846246c9f274566a6a9a40665213c083501872c49c3809990cf6ddd6fa8816c` (275,715 compressed tar bytes / 877,878 raw file bytes). Compared with 0.39.1, its packed files differ only in version/documentation, a comment in `src/search.js`, and the shared vendor/provenance. The actual runtime-generating search function is unchanged: all six localized/unlocalized generated scripts match the prior package byte-for-byte. The original full-global effect reproduction must be replayed from the historical 0.39.1 checkout or the separate upstream [research reproduction](https://github.com/sathvikc/lume-js/tree/270347a37f3b359393dc3a2278c97e89de9bd816/research/synchronous-subscriber-tracking), since the new subset intentionally does not export unused `effect`.

After the separate game recording/encoding completed at approximately 19:25 UTC, repeat the potentially contended subpath title and both guide scopes, plus the A/A. Another cloud research task could still be active; this is a quieter local repeat, not an exclusively reserved host. [Aggregate](summary-quiet.json), raw `quiet-*.json`:

| Scope | Full current median/max (ms) | Bundle-only median/max | Combined median/max |
| --- | ---: | ---: | ---: |
| Subpath title 3.14 | 23.3 / 271.6 | 31.9 / 297.1 | 34.5 / 262.0 |
| Subpath title 3.13 | 27.3 / 694.6 | 23.4 / 654.4 | 18.5 / 211.6 |
| Root guide body 3.14 | 25.0 / 58.9 | 25.0 / 46.2 | 20.6 / 42.6 |
| Root guide body 3.13 | 23.0 / 62.9 | 25.9 / 77.5 | 20.9 / 65.9 |
| Subpath guide words 3.14 | 28.5 / 117.0 | 27.9 / 71.9 | 25.3 / 105.8 |
| Subpath guide words 3.13 | 35.2 / 113.4 | 28.7 / 94.6 | 29.6 / 119.1 |

The repeated bundle-only large-subpath maxima do not repeat the earlier dramatic tail differences. The quiet A/A full-current roles still differ: 872.4 vs 1,088.4 ms (3.14) and 559.7 vs 388.2 ms (3.13), despite identical output. This demonstrates substantial local timing variability. In these observations the bundle-only runtime preserves behavior and has mixed but no sustained large latency regression; the demonstrated win is bytes, not speed. The guard still lacks robust incremental end-to-end benefit. Do not extrapolate the timing distributions or treat a 3-context maximum as a production latency service-level objective.

### Final installed output and transfer

All 123 tests pass on the selected implementation. [Installed medium replay](final-builds.json) ran check and build on all twelve site configurations; the self-site has 17 pages and five assets at both bases. [Final scale replay](final-scale-builds.json) builds all four large projections with validation. Every file in the two historical search-only fixtures (471 each), both full Python title fixtures (982 each) and two guide fixtures (125 each) is byte-identical to the already measured bundle-only diagnostic. Repeating timing on those identical outputs is unnecessary.

[Final medium hashes](final-sizes.json) and [final scale hashes](final-scale-sizes.json) show exactly one changed file in every frozen enhancement configuration: `_lume/lume.global.js`, −10,419 raw / −3,409 gzip / −3,514 Brotli B. Both ordinary 456-file historical sites are byte-identical. The final own-site has seven changed files of 31, because its actual example and release documentation are updated; the ordinary host pages remain script-free. It would be misleading to count those content changes as pure library savings.

| Cold route, actual gzip script bodies | 0.38.2 historical | 0.39.1 | Final 0.39.2 |
| --- | ---: | ---: | ---: |
| Ordinary reading (JS off) | 0 | 0 | 0 |
| Title search | 1,777 | 11,861 | 8,452 |
| Body search | 1,889 | 11,862 | 8,453 |
| Body-words search | 2,266 | 11,863 | 8,454 |
| Arabic localized body | 1,930 | 11,862 | 8,453 |
| Code copy | 1,012 | 9,791 | 6,382 |

Unlike the rejected guard, final title→body warm transfer is unchanged at 3,464 B including Resource Timing overhead (shared vendor is cached); cross-copy warm is zero. The final inline counter root HTML gzip is 8,272 B versus 11,846 B, no external script. This includes altered example prose. Actual transfer uses local HTTP only in identity/gzip/Brotli with explicit caching; see `final-transfer-*.json` and `final-scale-transfer.json`. The smaller shared runtime is still larger than pre-dogfood scripts. It retains actual Lume.js behavior and zero ordinary-page JavaScript.

[Final three-pair build timing](final-build-performance.json) deliberately uses the earlier full-process probe with the repeat count changed from six to three (alternated order, both mounts). Observed medians root 4,344→6,660 ms, subpath 3,847→4,757 ms; root sampled RSS 282.0→260.8 MiB, subpath 271.8→275.4; sampled CPU ticks 626→851 and 547→665. The final sample is slower, even though generator source logic and all resolved package dependency versions/integrities are unchanged and the sole changed reading-site asset became smaller. Individual runs are variable (root prior 4,224–6,119 ms, final 5,493–6,826; sub prior 3,737–7,230, final 3,634–5,872). These are three local whole-process pairs on a shared host, not evidence of a causal build regression or a speed improvement. The earlier six-pair results describe the rejected combined candidate, not the final.

[Final watch](final-watch.json) repeats all four actual saves and invalid link, renamed target, CSS, config-pause and restore controls at both mounts. Every trial keeps the last valid 470-file output on error and restores its own exact initial hash. Save-to-rebuild median in the earlier current run versus final run: root 1,786→1,542 ms, subpath 2,716→1,223; save-to-verified-HTTP 1,813→1,559 and 2,735→1,254. The runs occurred at different times, not an interleaved latency experiment, so no watch-speed claim.

### Reproduction overview

Use exact pinned sources, archives, original site and snapshots described in the historical [dogfood](../lume-js-dogfood/README.md) and [search-scale](../search-scale/README.md) recipes. Pack/install each revision separately. `prepare.mjs` creates paired medium fixtures (same as the previous preparation, now copies the vendored runtime from both source revisions if present). `prepare-scale.mjs` in the preceding benchmark creates the paired Python projections. `prepare-prior.mjs` adds the 0.38.2 comparator. `three-browser.mjs` uses the same measurement protocol with three rotated revisions. `isolate-bundle.mjs` produces the separate diagnostic; to reproduce A/A copy its baseline folder into its candidate role in a separate disposable copy. `summarize-timing.mjs` reads raw receipts and calculates summaries. `rebuild-final.mjs` builds the final packed install using the original fixture inputs and asserts exact equality with the diagnostic search output. `scale-transfer.mjs` measures actual compressed transfer for both collections. Run regular browser, size, history, watch and build probes as in the preceding study, changing the build repeat count to three for the final bounded replay. Never substitute guessed results for raw receipt files.

[Final native functional replay](final-functional.json) passes the clipboard controls, keyboard, hidden disclosure, controlled async race/failure, visibility and untrusted-event refusals, missing runtime fallback, counter and actual blocked CSP fetch at both mounts and 320/1280. The [final browser history](final-history.json) again passes all 32 scenarios, 128 restored states and 28 keyboard-first cases, exact count/status/ranking and all JS-off lists, zero persisted BFCache observations. All final ordinary and enhanced transfer routes have zero unexpected console/page errors and no outside requests. Final Axe scan receipts `final-axe-*.json`: 64 scopes, zero violations/incomplete, 748 rule-pass instances in each revision. Scoped test only; not physical assistive technology or a WCAG certification.

The final package uses the exact same generated search app and verified standalone Lume.js subset measured above. No new dependency and no runtime changes to either upstream library. The evidence-only upstream effect reproduction changes no library code or version.

The final [packed type checks](final-types.txt) pass with TypeScript 5.9.3 and 5.4.5 in strict NodeNext/Bundler TS and JS, including completion tests. The final documented tarball SHA256 is `145631ff595040c474271e580af166a05b14c5fa50a9a7d3baeb1369eb977db0`, 276,305 compressed bytes / 879,448 summed raw file bytes. Its installed tree differs from the fully tested bundle-only package solely in the packed evidence document `docs/design/ADOPTERS.md`; actual final own-site check/build succeeds at both bases. Benchmarks and the maintainer-only bundling recipe are not shipped in the npm tarball. No publishing or deployment was performed.
