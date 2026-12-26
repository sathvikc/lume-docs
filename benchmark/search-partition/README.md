# Chunked full-text search: useful, but not a Lume Docs feature

## Decision

Keep the existing search. The [previous browser study](../search-scale/README.md) found a genuine need: the 970-page Python prose projection exceeds the 4 MiB native search-markup cap, and reordering the title index did not fix tail latency. This study tests a different architecture, not another DOM tuning pass.

Pagefind 1.5.2 is an author-side static index, with its own browser runtime and ranking. It produces a real full-text index for both versions. Load it only on a separate search page, on the first query; retain Lume's existing title page as a normal link, including without JavaScript. This is a disposable prototype, not an integration recommendation or a supported search mode.

The result is a tradeoff: much smaller initial shell, better page discovery, faster median local first result, but 2.55–2.83× as many cold first-query compressed response bytes and a previously zero-result query that now returns unrelated matches. The candidate fails the payload and behavior expectations. Do not change the existing runtime, cap, ranking, ownership or dependencies.

## Why this comparison

[Pagefind's indexing guide](https://pagefind.app/docs/indexing/) and [search API](https://pagefind.app/docs/api/) describe static chunks and loading result details individually. [Starlight](https://starlight.astro.build/guides/site-search/) uses Pagefind as its default. [VitePress](https://vitepress.dev/reference/default-theme-search.html) instead uses an in-browser MiniSearch index with fuzzy matching; adopting a different search engine is not a byte-equivalent optimization of literal Lume matching.

Use the exact [versioned Python archives and license preparation](../search-scale/README.md#pinned-real-sources-and-scope) from the earlier study, not scraped arbitrary new content. Both SHA256 pins matched. The actual installed Lume Docs 0.33.1 title builds contain 970 reading pages, 504 and 466 in their respective versions. Pagefind indexed the same 504 and 466 pages using separate version globs and the article selector; it does not index the native search page in this fixture. English only, no Japanese segmentation or translated interface claims.

## Method

- Use the exact 19-query sequence in the replay script (10 explicit target-page tasks, a negative, typing pattern, fullwidth input and clear). Target page paths are fixed independent of scoring. Native top five visible entries are compared with Pagefind's top five pages (plus up to three section links per page). A static independent reproduction of native ordering verifies the browser's first five links in every step and checks the stronger first-five-distinct-pages baseline too. No claim of equal relevance, section coverage, or general query accuracy.
- Three fresh browser contexts per engine, version and mount, rotating order; 24 measurement contexts plus four no-JS contexts. Use the same actual generated article HTML and a disposable static host staging copy, never modify Lume's owned output. Native title search is the baseline; the earlier guarded native variant did not satisfy its own p95 gate. The full-prose Lume check rejects this workload, so there cannot be a like-for-like native full-text timing.
- Actual sandboxed Chrome for Testing 156.0.8078.4 and Playwright 1.64.1, 320 CSS pixel viewport, no throttle. Measure wall-clock page navigation to input visible, then automation input to completed visible list/status plus two animation frames; the latter includes Playwright polling/dispatch. First-visible is their sum. Warm p95 is nearest-rank over the 54 subsequent steps per scope/mode. This is neither the earlier in-page handler measurement nor genuine painted pixels, INP, device or production-host performance.
- Localhost HTTP with gzip text response bodies; Pagefind binary files are served unchanged. Sum actual response body bytes at the server (not headers, request bytes, TLS or latency). Initial shell, first query and whole sequence measured separately. This is a controlled host, not production cache/network performance. Non-loopback browser requests are blocked; the test does not establish absence of all attempted network activity. No real search or private content is sent anywhere.
- Objective acceptance: cold first-result bytes reduced by at least 20%, alongside a 20% or greater first-result or warm p95 improvement; named destination coverage must not fall, links/fragment targets and version scope must be correct, no stale results on rapid typing/clear, retain native no-JS fallback and default output. This criterion is used for the study, not an independently timestamped preregistration.

## Observed results

Values are median wall-clock times in ms except warm p95. Bytes are compressed local response bodies.

| Mount / Python version | Native → Pagefind ready | Native → Pagefind first visible | Native → Pagefind warm p95 | Native → Pagefind first bytes |
| --- | ---: | ---: | ---: | ---: |
| Root / 3.14.0 | 706 → 70 | 838 → 525 | 376 → 267 | 104,940 → 297,185 |
| Root / 3.13.0 | 447 → 70 | 547 → 397 | 280 → 234 | 98,684 → 253,359 |
| Subpath / 3.14.0 | 759 → 75 | 896 → 466 | 355 → 190 | 105,602 → 297,192 |
| Subpath / 3.13.0 | 670 → 98 | 809 → 488 | 285 → 182 | 99,382 → 253,366 |

Pagefind's initial shell uses 3,806–3,814 bytes before query; after all 19 steps the candidate uses about 1.47 MB per scope, versus the native page's unchanged 98–106 KB. The two version index directories occupy approximately 9.5 and 8.8 MiB on this machine (filesystem allocation, not transfer). The cold payload is larger even though Pagefind lazily loads chunks rather than the whole index.

The intended page lands in the first five displayed result entries for 4/10 native tasks and 10/10 Pagefind tasks in every context. Deduplicating native entries into the first five distinct pages still yields 4/10. Native favors earlier What's New sections for several library terms; Pagefind finds the desired library page. This is a small chosen task list, not a relevance benchmark for arbitrary queries. The existing negative `zz-lume-no-match` returns zero native entries but Pagefind 35/34 pages respectively; do not reclassify that negative after seeing the results. The engines also differ on other counts and fullwidth behavior. The prototype shows only five pages and up to three section links, not the full native ordered list.

Every sampled displayed link resolves to its generated file, and sampled fragments exist. Every sampled result lies within the selected version (including subpath); each no-JS fallback is reachable by keyboard and leads to a real destination. Clear retains input focus; rapid typing then clear stays empty after 800 ms; a subsequent query and keyboard-activated result work. No viewport horizontal overflow at the sampled steps. These are small browser checks, not a proof of arbitrary asynchronous races, full search-index correctness, screen-reader behavior, WCAG or physical-device performance. The staging page does not assert a production CSP; retain Lume's existing restrictive CSP and do not relax it for this experiment.

Actual project-subpath comparison confirms all 980 original generated files remain byte-identical in staging. Reading pages remain untouched; the package has no Pagefind runtime or config change. Generated indexes, archive content, staging output and browser binaries are not committed. [Compact receipt](receipts.json) includes every measured step's time, bytes, status, observed result link hash and task outcome.

## Replay

Prepare the Python corpus using the [earlier pinned extractor](../search-scale/prepare.py) and a disposable consumer with the actual 0.33.1 tarball installed. Install **pagefind@1.5.2** and **playwright@1.64.1** as separate author-side tools, not as Lume dependencies. Use the same pinned Chrome archive specified in the earlier study. For each `root-title` then `project-title` configuration, build in the consumer with its installed CLI. Choose an empty staging path (the script refuses an existing one):

```sh
# From the Lume Docs checkout; paths are illustrative.
python benchmark/search-partition/stage.py /tmp/consumer /tmp/stage-root /tmp/tools/node_modules/.bin/pagefind root-title
node benchmark/search-partition/probe.mjs /tmp/stage-root /tmp/chrome /tmp/tools/node_modules/playwright/index.mjs root /tmp/root.json
# Rebuild consumer with project-title, then use stage-project and project.json.
python benchmark/search-partition/stage.py /tmp/consumer /tmp/stage-project /tmp/tools/node_modules/.bin/pagefind project-title
node benchmark/search-partition/probe.mjs /tmp/stage-project /tmp/chrome /tmp/tools/node_modules/playwright/index.mjs project /tmp/project.json
python benchmark/search-partition/summarize.py /tmp
```

Do not publish the disposable stage as a supported recipe. A real integration must address CSP, accessible result pagination, explicit language/version indexing, partial failures and update/ownership separately. Pagefind offers valuable full-text discovery for a site that explicitly prioritizes it, but this experiment does not justify adding it or a new Lume search implementation to the library. Keep simple title search for now; unresolved larger-prose workloads warrant a real adopter's requirements rather than expanding the cap.
