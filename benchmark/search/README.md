# Exact-destination ordering (0.20.1)

## What was measured

The 0.20.0 installed CLI generated the existing pinned ten-version
Lume.js docs-only fixture (403 original Markdown pages), with search
enabled. The source manifest SHA-256 is
ee537bb1b182ebb30187ee5daa459eb579a6eaec34935a4df37503cb99b489eb
at both deployment mounts. The existing importer pins all ten upstream
commits (latest v2.7.0 and main d03d08b); no upstream content is committed
here. The baseline is exact commit d9a6b54007bbf4b21f752a911cc31a7939a6a507.
There are 3,559 indexed rows, ten collection-specific static search pages.
The reference HTML parser (already installed with the original site) is
parse5 7.3.0. Each link and its fragment was resolved against the actual
generated document, 403 distinct pages. The two mount paths give the
same query counts and ranks.

Queries are 36 manually designed developer tasks, not real search logs.
They were frozen before running any generated search index; the candidate
was selected on development results before executing confirmation.
See PROTOCOL.md, queries.json, and DECISION.md. Local Git commits and
their later equivalent remote trees record the ordering; chronology is
author-reported, not independently time-stamped. Queries use explicitly
selected collections and known-answer page/section targets, not exhaustive
relevance labels. More than one answer may be reasonable. No cross-version
search or automatic inference of the user's intended release is claimed.

The emitted client runs in a small Node DOM model over actual HTML rows.
No real browser available: this is not user-perceived time, network,
accessibility, rendering, or browser DOM mutation measurement. It also
checks clear restores the original DOM list and visibility. Raw JSON
records first five matches, first judged rank, count and timing per query.

## Results

| split (16 positive, 2 negative each) | first row before → after | top 3 before → after | top 5 before → after | mean reciprocal rank before → after |
| --- | ---: | ---: | ---: | ---: |
| development | 11 → 13 | 13 → 13 | 13 → 13 | .7500 → .8125 |
| confirmation | 9 → 11 | 12 → 12 | 12 → 12 | .65625 → .71875 |

All counts unchanged, negatives zero in both versions, and no judged top-five
loss. The confirmation gain meets the predeclared minimum two new first
results: effect() and WATCH() move from second to first. Development
repeat and computed() behave similarly. createCleanupGroup remains
second in its scope: an exact function heading and exact title can tie.
Exact label means complete page title or section heading, normalized as
before with optional trailing zero-argument parentheses for priority;
remaining matching rows keep reading order. This is ranking only:
body/task queries localStorage, Node workers, javascript: URLs, save keys
storage, and when keys change remain misses. Typos remain misses as
expected of literal matching. These tests do not establish full-text search
need or human preference, but they identify a distinct next evaluation area
(body terms) without committing to a new dependency.

| evidence | root | /lume-js/ |
|---|---:|---:|
| ten static search HTML files (uncompressed bytes) | 436,632 | 465,344 |
| sum of gzip bytes (per file, not download of whole corpus) | 75,746 | 76,172 |

At each mount, 466 of 467 generated files are byte-identical (including
all ten search HTML files); only the shared search script differs.
The shipped JS is 1,724 bytes vs 1,054 (gzip 778 vs 512); no additional
index, network request or dependency. The frozen experimental script is
1,733 bytes due to the different comment; its confirmation matches the
installed shipped script exactly excluding timing and script size.
A reader visits one collection's search page; the total corpus sizes are
not a single transfer. Per-collection sizes are in the recorded JSON
(e.g. latest root 41,297 bytes / 7,556 gzip; 356 rows).

The Node root confirmation baseline median-of-query-medians was ~0.023 ms
vs ~0.427 ms for experimental ranking. At subpath ~0.024 vs ~0.451 ms.
The artificial list model reorders via an array filter per appended row,
so these overhead figures are **not browser performance**. Actual reorder
cost may vary with DOM size; the existing 20,000-row/4-MiB limits still
apply. Do not claim latency improvement. The existing static no-script
fallback is byte-identical and needs no client execution.

Additional non-Lume.js fixture: the existing six-page pinned Lume SSR 0.1.1
docs importer at /lume-ssr/ with search enabled produces 67 valid rows,
10,216 bytes HTML (1,980 gzip); only the shared client file differs between
installed versions. This is a structural check, not a post-hoc relevance
score.

## Reproduce

Use the existing examples/lume-js-docs README steps to obtain the
pinned checkout and original-site build, and install the exact baseline
and current packages into separate consumer directories. For each base
(/ and /lume-js/), run import-all.mjs; set top-level search:true in the
generated config. Build with the installed CLI (twice, preserving each
output directory). This experiment uses the docs-only variant, without
optional landing pages/demos. The three known v1.0.0 source exceptions
remain explicit. The source manifest and generated output comparison
can be reproduced without changing upstream sources.

From the current checkout:

    node benchmark/search/probe.mjs /absolute/path/to/prior/dist-docs / dev /absolute/path/to/parse5/dist/index.js
    node benchmark/search/probe.mjs /absolute/path/to/current/dist-docs / confirm /absolute/path/to/parse5/dist/index.js

Use /lume-js/ with the corresponding subpath output. Optional fifth argument
benchmark/search/ranking-candidate.js runs the frozen development candidate
against the previous output. Inventory mode validates all result links
and records sizes without scored queries. Run npm test for the full
suite, including one new client ranking/filter/clear regression using
the emitted script. Browser behavior remains unverified.
