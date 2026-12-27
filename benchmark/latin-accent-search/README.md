# Missing accents in local search

**Decision:** keep the existing literal search. Canonically equivalent accents already work; a missing-accent retry improves a narrow real task set but also returns words with different meanings. Do not broaden normal results or add a locale-specific accent setting on this evidence.

## Frozen inputs

Nine real MDN JavaScript reference pages (map, reduce, filter in French, Spanish and Brazilian Portuguese) at [a1937e85aabe8ded387f46bd8ba74285588eaa30](https://github.com/mdn/translated-content/tree/a1937e85aabe8ded387f46bd8ba74285588eaa30) were verified against their Git blob IDs. The local excerpts preserve their actual title and first relevant prose paragraph, replace one display macro with its plain label and internal glossary links with their text, and link to the pinned original. MDN documentation is [CC BY-SA 2.5 with attribution](https://github.com/mdn/content/blob/b7f0930346223bb7a1b2e425e7dfdc8be3a4af5d/files/en-us/mdn/writing_guidelines/attrib_copyright_license/index.md); no third-party source prose is committed here. These short excerpts are not a full MDN site migration or exhaustive relevance corpus.

[Protocol](protocol.json) SHA-256 `a0de3c1616a842891993a5e072e8ccea67124d1d12a90f55df33387b9bc6bbe7` was frozen before scoring. The six development/holdout targets are distinct map/reduce source files within the same language/API family. Filter pages are distractors. For each target, the task is a manually specified accented query, the same query without the accents, and a canonically decomposed query. These are not logs of real user queries. Three absent or punctuation-altered queries per language and ten controlled meaning/identifier boundaries were also frozen.

The disposable comparator keeps every successful literal/segmented result unchanged. Only an empty `body-words` result for an ASCII query in `fr`, `es` or `pt-br`, with at least four contiguous letters, may retry after removing acute, grave and circumflex marks from indexed Latin vowels. It does not remove tilde, cedilla or umlaut, change punctuation, or activate for German/Vietnamese. This is a conservative comparison, not a supported search option. [Unicode normalization](https://www.unicode.org/reports/tr15/) distinguishes real canonical equivalents from accent removal; [RAE's orthography guidance](https://www.rae.es/diccionario-estudiante/docs/ortografia.pdf) describes accents that distinguish meanings.

## Results

Installed Lume Docs 0.44.4 (`e04cf8262dc33a93638888b0f2207cfd62c96190b541b01899c0d065cadeb352` SHA-256), Node 24.24.0 and Chrome 156.0.8078.4. Root and `/pkg/` agree. Counts per mount (18 real tasks):

| Search mode | French | Spanish | Brazilian Portuguese | Total |
| --- | ---: | ---: | ---: | ---: |
| Title and heading | 4/6 | 0/6 | 0/6 | 4/18 |
| Body | 4/6 | 4/6 | 4/6 | 12/18 |
| Body-words | 4/6 | 4/6 | 4/6 | 12/18 |
| Disposable retry on body-words | 6/6 | 6/6 | 6/6 | 18/18 |

All 12 successful body-mode targets (accented and decomposed) ranked first. French titles themselves include the word “méthode”; Spanish and Portuguese titles use the API name, explaining the expected title-only misses. All nine corpus-negative queries per mount remained zero. The current installed search returned zero for every controlled meaning/identifier negative. The comparator introduced two false positives out of ten controls: `publico` matched a lone `público`, and `cote` matched a lone `côté`. Short `si`, `a` and `avo`, German `schon`, Vietnamese `ban`, Spanish `ano`, explicitly accent-marked misspelling and slash/dot distinctions were retained as nonmatches. The minimum length and language scope were not sufficient to safely infer meaning. The real improvement is small, selected and not enough to justify those false hits. No additional heuristic was fitted after results.

The actual two browser runs each replay 162 queries across three modes, three languages and two mounts; observed visible link order exactly matches the installed ranker. All 18 JavaScript-disabled lists remain visible without search controls. The second replay adds 18 real API-identifier keyboard result activations and Back restorations. Search data and results are scoped to the current collection. Version leakage is covered by existing tests, not an additional historical-version browser replay here. The comparator scores the actual generated index in Node, not a modified browser or shipped app. No new client script or package bytes were proposed.

The existing shared search runtime and app script sum to about 21.2 KB raw, 8.45 KB gzip or 7.54 KB Brotli (locally compressed actual served files; not a network transfer claim). Second-run median fill-to-observed-result times for title/body/body-words were 14.7/12.7/14.0 ms; these are a small local browser observation, not candidate timing or a speed comparison. The source-only study does not claim universal language accuracy. Practical workaround now: type the method identifier (`map()`, `reduce()`), or include the intended accents; do not silently replace the user's terms.

## Replay

Retrieve the nine exact source files listed in the proof from the pinned MDN checkout, preserving their repository-relative layout, and install the approved package in a separate project. Use a local Playwright Core and Chromium:

```sh
node benchmark/latin-accent-search/verify.mjs MDN_CHECKOUT EMPTY_WORK INSTALLED_LUME_DOCS PLAYWRIGHT_INDEX_MJS CHROME
```

The [original](original.json) and [second](results.json) receipts preserve all rows and controls; scored counts and ranks are identical. The second includes the additional keyboard/Back checks. No runtime, dependencies, public docs, default output or version changed.
