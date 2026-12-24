# Optional prose search (0.21.0)

## Evidence

The exact 0.20.1 baseline package at 709f7f0cea86e325d9ad40d85a55ca70db5d9809 generated the separate v2.8.0 release smoke fixture (403 docs across 10 released versions, plus catalogue/changelog; main equals release tag; no next). Also generated the pinned six-page Lume SSR example at commit db2be5d732a924c6349e543c14c42c86828df419. Both are public, previously imported fixtures. The prior ten-version v2.7.0 36-query search benchmark is unchanged, not re-scored as a new experiment.

48 manually designed known-answer queries (24 development and 24 confirmation, 21 positives and three negatives per split) were frozen before querying the generated baseline or candidate. Some known earlier body misses were used only in development. We did not select queries against search output. See PROTOCOL.md, queries.json, DECISION.md and frozen source/decision Git trees. Chronology is author-reported. Acceptance requires three new top-five body matches without loss of prior top-five matches, no new negatives, correct scope and incremental gzip below 64 KiB per search page for these fixtures. Labels are manually judged from source, not actual logs or complete human relevance judgments. Queries deliberately include literal-matching misses, synonyms and typos.

| split (21 positives each) | first match before → after | top 3 | top 5 | MRR |
| --- | ---: | ---: | ---: | ---: |
| development | 4 → 17 | 4 → 18 | 4 → 18 | .19048 → .83333 |
| confirmation | 3 → 16 | 3 → 16 | 3 → 16 | .14286 → .76190 |

All prior top-five matches preserved; all three negatives per split still empty. Confirmation has 13 new first results; exact API/title and heading priority remains. Typos still miss; "code fn throws undefined", "input ignored dollar", "modified array assigned", and "logged on every read" did not produce a judged first-five destination. No claim that a different query would not find them. This is not full-text across arbitrary syntax, synonyms, code, or human preference.

Candidate: a local static lookup matching all normalized whitespace-separated literal terms within one visible prose block, with inline code but not fenced/preformatted code. Existing title/heading matches first in their previous rank order; body-only matches sorted shortest matching block then original order. Existing search rows/anchors retained; no duplicate results manufactured. Experimental candidate was frozen after development, before confirmation. Installed output uses the same ranking, with an equivalent incremental minimum calculation rather than a spread of an unbounded list. The probe reads data-body attributes from actual installed HTML, and confirms exact ranks, counts, top-five links on all 48 queries, both release mounts and SSR. Only timing fields differ. It verifies every search link/anchor lies in the selected collection: 3,561 rows across 403 release docs and 67 rows/six SSR pages. The actual body attributes are structured JSON safely escaped on the sanitized article AST. No browser available; emitted JS runs in Node's small DOM model, not in a browser.

## Size and compatibility costs

| current collection | title mode bytes / gzip | prose mode bytes / gzip |
| --- | ---: | ---: |
| v2.8 root latest | 41,842 / 7,665 | 225,436 / 65,976 |
| pinned SSR | 10,216 / 1,980 | 51,713 / 16,251 |

Worst root incremental gzip 58,311 bytes. The opt-in script is 2,165 bytes (911 gzip) vs title script 1,724 (778 gzip). No additional fetch or CSP change. Search transfer is per collection; other reading pages are unchanged. Node DOM model median-of-query-medians for confirmation is about .055 → 2.0 ms (release), .016 → .215 ms (SSR), timing varies; **not browser timing**, rendering or accessibility measurement. Body attribute increases static page size and query CPU. Keep title lookup as the small default option. Existing 20,000-row and 4-MiB escaped-markup limits include body data. No new package or service. Pagefind could be a comparator for larger/fuzzy needs; not installed or measured here.

In default title mode, separately installed prior and candidate produced byte-identical 470 files per current-release mount and 13 files for SSR. Opt-in changed only ten search HTML pages and replaced search.js with search-body.js (SSR one search HTML page and script); all other bytes exact. Only collection opt-in emits the prose asset. Browser binary missing, so no browser keyboard/accessibility or latency claim. All 49 source tests pass, including scoped/escaped prose, literal block ranking, clear, exclusion of fenced text and the escaped index cap. 56 packed and installed files match source byte-for-byte. No runtime dependency changes.

## Reproduce

Use examples/lume-js-docs/import-release-28.mjs for the exact v2.8 upstream build and examples/lume-ssr-docs importer for the pinned six-page SSR example, using the documented source pins. Set search:true in each generated fixture and build with the exact installed 0.20.1 package; use root and an independent subpath such as /project/ for release and /lume-ssr/ for SSR. Keep the generated defaults and repeat with installed 0.21.0 before toggling search:'body'. Compare directories byte-for-byte in default mode. For each corpus use actual installed output, for example:

    node benchmark/body-search/probe.mjs /abs/prior-output / release dev /abs/parse5/dist/index.js baseline
    node benchmark/body-search/probe.mjs /abs/prior-output / release dev /abs/parse5/dist/index.js candidate
    node benchmark/body-search/probe.mjs /abs/body-output / release confirm /abs/parse5/dist/index.js installed

For SSR use base /lume-ssr/ and corpus ssr; for alternate release base use /project/. The actual generated HTML parser was parse5 7.3.0 already installed with upstream, not a package dependency. The installed mode probes the emitted body script and data attributes; the only post-freeze harness adjustment selects that emitted asset rather than the absent title-only script. Run npm test; no deployment required. The excluded benchmark raw JSON is not in the published package.
