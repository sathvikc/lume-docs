# Large versioned search: measured limits, no runtime change

## Decision

A large static list has a real cost. Keep the existing search and its no-JavaScript list for now. The tested DOM optimizations reduce median query time or mutation counts but fail the tail-latency requirement. In particular, moving only exact-priority rows seems attractive until Chromium performs the first large layout.

The documented recommendation is still title/heading search first, and a smaller, coherent collection for prose-heavy lookup. A chunked search architecture such as [Pagefind](https://pagefind.app/) merits its own evaluation when a real site needs full-text lookup across thousands of pages. Its chunked-index transfer claims are from its documentation, not our measurements. Do not sacrifice this project's readable static fallback or change matching/ranking just to improve a benchmark.

## Pinned real sources and scope

Two official immutable Python documentation HTML ZIPs, obtained from Python.org's release archive, not from the language runtime or an untrusted generator:

| Source | SHA256 | Selected source pages | Source headings beyond title | Paragraph/definition blocks |
| --- | --- | ---: | ---: | ---: |
| [Python 3.13.0 HTML archive](https://www.python.org/ftp/python/doc/3.13.0/python-3.13.0-docs-html.zip) | `bfda676cc27992bdc1fec532fb8c826086a36cbf2a5ca95f34a224f10ff2cf9c` | 465 | 5,187 | 83,571 |
| [Python 3.14.0 HTML archive](https://www.python.org/ftp/python/doc/3.14.0/python-3.14.0-docs-html.zip) | `ca956069ba216b37002594d4c2756cea4e24a6dcf3540363c4a1fa172dbba451` | 503 | 5,573 | 90,843 |

Python docs are licensed under the [PSF License Version 2](https://docs.python.org/release/3.13.0/license.html); the actual archived license and copyright pages are rendered as local text in each disposable fixture, with per-page source attribution and explicit extract notice. No downloaded content or source is committed. Code examples are excluded. This is a controlled search projection of the actual article titles, headings and paragraphs/definition-term text, with whitespace normalized and Markdown punctuation escaped. It is not a full Sphinx conversion or Python docs visual/relevance benchmark. Exclude navigation, raw scripts, preformatted code and sidebars. Site-wide index and search pages outside the selected categories are excluded; each of the 11 category landing pages (`index.html`) is included per version. Complete selected categories: library, language reference, HOWTO, tutorial, C API, extending, using, installing, distributing, FAQ and what's new. One small fixture entry per version yields 970 generated reading pages, compared to the earlier 406-page historical Lume.js corpus.

The unmodified 0.33.1 full-prose `check` fails the 4 MiB search index cap at root. For body mode use the complete tutorial, HOWTO and language reference categories (57 and 54 real pages, plus two fixture entries, 113 reading pages), not arbitrary truncated paragraphs or repeated synthetic pages. The English corpus tests ordinary matching in body-words mode, not word segmentation in Japanese.

## Protocol

- Fixed query sequence includes exact labels, broad and zero-result terms, six incremental typing steps, NFKC fullwidth query and clear. Never change queries or relevance between variants.
- Baseline: unchanged installed search script. Strong simple comparator: avoid setting the hidden property when it already has that value. First candidate: guarded, cursor-based exact full-order insertion instead of appending every row. Second title-only candidate: restore only previously promoted rows, prepend current exact matches. Source-only script overrides in the same local browser route; no runtime candidate is shipped.
- Three fresh contexts per variant per scope, rotating variant order. Actual sandboxed Chrome for Testing headless shell 156.0.8078.4, Playwright 1.64.1, 320 CSS px on a cloud desktop CPU. No CPU throttling, no real phone or WebKit. Same generated HTML and local preview. Track document-content-loaded time (includes deferred initialization), event handler duration, forced layout time and two-animation-frame elapsed time. Frame elapsed is a proxy, not an instrumented paint or end-to-end physical input delay. Do not equate it with INP.
- Compare every complete ordered list of hrefs/hidden flags and status text by SHA256 each step, not only the top five. Clear restores the initial hash and input focus. Real no-JS list navigation and same-scope results. Independent static verifier resolves every href and heading fragment to generated files. All title queries have equivalent counts/first destinations across mounts after removing the mount prefix. No network beyond local preview and its generated assets; no browser-facing raw Python HTML.
- Acceptance criterion used for the study: material 20% or greater p95 handler+layout reduction in both large version scopes, no material regression in smaller guide controls or other modes, exact output/query behavior. Reject regressions even if median improves.

## Actual browser measurements

The page carries every indexed link, so transfer is not only the small search script. Gzip/Brotli below are offline compression estimates, not measured server/network transfer.

| Workload (3.14.0 / 3.13.0) | Rows | HTML bytes | Gzip bytes | Brotli bytes |
| --- | --- | --- | --- | --- |
| Full title, root | 6,077 / 5,653 | 857,016 / 796,856 | 101,790 / 95,534 | 77,235 / 72,930 |
| Full title, subpath | 6,077 / 5,653 | 905,656 / 842,104 | 102,452 / 96,232 | 77,703 / 73,301 |
| Guide body, root | 820 / 772 | 1,138,186 / 1,059,241 | 316,294 / 294,661 | 252,209 / 235,317 |
| Guide body-words, subpath | 820 / 772 | 1,144,793 / 1,065,464 | 316,513 / 294,923 | 252,460 / 235,559 |

Full-title p95 synchronous handler plus forced layout, milliseconds (3.14 / 3.13):

| Run | Baseline | Guard only | Move candidate |
| --- | --- | --- | --- |
| Root, generic cursor | 171.2 / 127.2 | 143.8 / 114.0 | 281.2 / 455.0 |
| Root, exact-priority | 151.6 / 118.9 | 135.2 / 122.2 | 282.0 / 455.7 |
| Subpath, exact-priority | 143.0 / 128.4 | 132.1 / 135.7 | 277.6 / 440.7 |

The refined title candidate reduces root median handler+layout from 12.2/12.9 ms to 5.0/4.9 ms and reduces counted li additions/removals from 401,082/373,098 to 684/564 over the measured sequence repetitions. Yet p95 gets substantially worse. The first narrow query often incurs a 282–455 ms layout, and clearing thousands of previous hidden rows is expensive regardless of candidate. Deferred controls similarly become available quickly on this machine (full-title median document-content-loaded roughly 40–48 ms), but this does not establish first paint or mobile network readiness. Guard-only is insufficient under that threshold.

Guide body/control p95 handler+layout (baseline / guard / generic cursor), milliseconds:

- Root body, 3.14: 40.4 / 39.2 / 23.8; 3.13: 21.7 / 19.6 / 19.8.
- Subpath body-words, 3.14: 35.5 / 20.5 / 24.3; 3.13: 27.0 / 27.8 / 21.7.

Gains vary by collection/mode and do not justify a broader change. All variants matched exact full ordered results and status hashes. Across root/subpath titles, all 23,460 search links and 21,520 fragment occurrences resolve; both guide configurations add 3,184 links and 2,958 fragments. No extra generated script on normal reading pages or new dependency. [Compact measurement receipt](receipts.json) contains aggregate timings, payloads, query-result hashes, and first-query times; complete per-step timing output is generated by the replay script.

## Replay

Use the exact archives above saved as `python-3.13.0.zip` and `python-3.14.0.zip` in a source folder, a new disposable consumer with Lume Docs **0.33.1** installed, Python 3.12 and lxml 6.1.1 (author-side verification only). The official Chrome archive SHA256 is `c3e50596aef52c58f8fda3c6b3411c33d34c88b177b3ed1c2243359fd3b8ba20`. Run:

```sh
python benchmark/search-scale/prepare.py /path/to/archives /path/to/consumer
# In the disposable consumer; choose one generated configuration label.
node -e 'const fs=require("fs"),c=require("./search-configs.json");fs.writeFileSync("lume.config.mjs","export default "+JSON.stringify(c["root-title"]))'
node node_modules/lume-docs/src/cli.js build
# From this repository:
python benchmark/search-scale/verify-links.py /path/to/consumer root-title
node benchmark/search-scale/probe.mjs /path/to/consumer /path/to/chrome /path/to/playwright/index.mjs root-title /path/to/receipt.json 3 1 priority
```

Repeat for `project-title` (priority), `root-body-guides` (moves), `project-body-words-guides` (moves), and the initial `root-title` generic-cursor trial (moves). `root-body` is the intentionally rejected full-prose check, not a partial index. Exact corpus, routes and semantic hashes are reproducible; timing variation is expected. No historical Lume.js rebuild or physical-device/AT certification is claimed for this docs-only study.
