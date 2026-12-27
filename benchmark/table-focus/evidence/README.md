# Original table focus receipts

These files preserve the original benchmark stdout associated with Lume Docs 0.44.2 at commit `c2fac85b77736f0d41e82963dd570ec23518f81b`, tree `95e3fafba8aa62f1a5a012a880fe2ab258604513`. The earlier [benchmark write-up](../README.md) gives the source pins, browser versions, commands and scope.

| File | Contents |
| --- | --- |
| [matrix.jsonl](matrix.jsonl) | Original concatenation of the nine primary logs. It contains 64 browser cases, including four native zoom cases, six scoped Axe scans and nine output summaries. The root and subpath summaries include 816 HTTP byte comparisons. |
| [ssr-built-in-theme.jsonl](ssr-built-in-theme.jsonl) | Four additional browser cases and the output summary from the pinned SSR source with the built-in stylesheet alone. The summary includes another 198 HTTP byte comparisons. |
| [npm-test.txt](npm-test.txt) | Original `npm test` stdout with 136 passing tests. |
| [npm-pack-0.44.1.json](npm-pack-0.44.1.json) and [npm-pack-0.44.2.json](npm-pack-0.44.2.json) | Original `npm pack --json` receipts with archive metadata and file inventories. |

The JSONL output summaries record the check and build results, generated CSS and page sizes, and watch results where exercised. They record comparison totals. Individual HTTP bodies were not saved as receipts.

The original tarballs were checked during this handoff. Their SHA-256 values were `9d946ae8f75caf8f7e7c6ef0ff889e964ef499e2a0931f6accc548ba6a511490` for 0.44.1 and `1f972c5f68ed35b9fda0db1dab817c285a86acdaa6b5abec75af0233a56764bf` for 0.44.2. The retained final 0.44.2 tarball was byte-identical to the one used for testing. The browser, parity and unit suites were not replayed for this evidence handoff.
