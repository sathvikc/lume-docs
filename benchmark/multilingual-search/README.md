# Search in Japanese, Chinese and Arabic

## Decision

Keep title and body lookup literal. The existing optional word mode is useful for Japanese and Chinese. For Arabic, add a conservative zero-hit retry without optional vowel/pronunciation marks (harakat) to the same word mode. Do not translate, stem, remove letter distinctions, broaden a successful query or add a search dependency.

The real test shows nine additional Arabic top-five targets: 4/13 → 13/13, including 5 new development and 4 holdout targets. Existing successful results stay exactly ordered. All eight intentionally absent Japanese/Chinese/Arabic queries remain empty. This is a small manually judged task set, not an Arabic relevance corpus or search-engine ranking.

## Correction within unreleased 0.43.0

The independent review found an unintended second input bound in the fallback. A 128-code-unit query ending in the Arabic presentation-form ligature and `@` can expand to 129 under NFKC. Calling the literal ranker again on that intermediate previously dropped the final `@`. A second normalization could also compose mixed-script text after mark removal: U+0627 U+1100 U+064E U+1161 became U+0627 U+AC00 instead of retaining the folded jamo. Both cases were actual false matches under the original fallback; normal literal lookup was empty.

The corrected fallback abstains if the folded query exceeds 128 UTF-16 units or would change under a second normalization. It still accepts expansions within the bound, retains required punctuation, and preserves exact successful literal matches even if their normalized form expands beyond 128. The tradeoff is an empty result for an unusual expanded/non-idempotent retry rather than silently losing or changing meaningful characters. This is a narrow fix to the unpublished version; no new setting or version bump.

Actual installed previous-vs-corrected browser proof: 36 synthetic controls (9 × both mounts × both versions) pass, including the two false hits removed, valid ligature expansions, punctuation, marked forms and conservative over-bound abstention. All 12 frozen source adaptations were recreated byte-identically. The fresh full browser replay compares all 328 rank/count/order rows against the immutable original receipts; every row is exact. Both variants have 68 files per mount, 67 byte-identical; only the Arabic localized fallback script differs. 264 public GET and 264 HEAD checks, 36 browser checks and 24 transfer journeys replayed. Actual watched edit/archive/last-good/restoration and own-site 32 exact files per mount also replayed. 133 tests passed, both own check/build mounts passed. No historical 403-page replay.

The original measurements below and original evidence describe the first implementation at f5c2f32 and are retained unchanged. The corrected actual Arabic localized script is 9,234 raw / 3,475 gzip / 2,998 Brotli bytes (previous 8,941 / 3,340 / 2,892). Corrected cold script transfer in the same setup is 8,764 gzip / 7,796 Brotli including unchanged shared Lume.js; previous 8,629 / 7,690. Same-scope warm remains zero. The package has 117 files; only the source helper and detailed reference differ. The pack is 291,362 bytes, SHA-256 `8325f5d6d74a535830c52b532dcd79c1bc294278aa93b531129e3f5054b4556c`; previous original pack is 291,180 bytes, SHA `daa2e7a331117500c175d71bcee39186551096a958ceb1b48b02687b52890575`. No new performance claim. See the [boundary receipt](evidence/correction-boundary.json), [exact corrected comparison](evidence/correction.json), [watched preview](evidence/correction-watch.json) and [own-site parity](evidence/correction-own.json).

Replay the narrow correction using separate installed original f5c2f32 and corrected packs:

```sh
node benchmark/multilingual-search/boundary.mjs ORIGINAL_PACKAGE CORRECTED_PACKAGE BOUNDARY_DIR PLAYWRIGHT_ENTRY CHROME_BIN
LUME_MULTILINGUAL_CORRECTION=1 node benchmark/multilingual-search/probe.mjs CORPUS CORRECTION_DIR ORIGINAL_PACKAGE CORRECTED_PACKAGE PLAYWRIGHT_ENTRY CHROME_BIN > correction-replay.json
node benchmark/multilingual-search/verify-correction.mjs correction-replay.json ORIGINAL_PACKAGE CORRECTED_PACKAGE ORIGINAL_TARBALL CORRECTED_TARBALL
```

## Inputs and frozen protocol

The 12 new pages are not the six Japanese chapters or earlier Arabic controls in [0.24.0's study](../locale-search/README.md). Four Japanese Rust Book chapters (vectors, strings, hash maps and Result) use the exact dual MIT/Apache-2.0 [5092e539 source](https://github.com/rust-lang-ja/book-ja/tree/5092e5395bf32a65b277c3b1cc1a81ba288c7d46/src). Four different Arabic Rust Book chapters (structs, methods, enums, match) use [f01222ab](https://github.com/Khaled-Ghallab/book-rust-ar/tree/f01222ab7c286f478053bd39b762f3c8603e85f3/src), also dual MIT/Apache-2.0; these real translations visibly contain vocalization marks. The distinct Chinese corpus uses four actual MDN JavaScript reference pages at [a1937e85](https://github.com/mdn/translated-content/tree/a1937e85aabe8ded387f46bd8ba74285588eaa30/files/zh-cn/web/javascript/reference/global_objects), under [MDN's text attribution/CC BY-SA 2.5 guidance](https://github.com/mdn/content/blob/b7f0930346223bb7a1b2e425e7dfdc8be3a4af5d/files/en-us/mdn/writing_guidelines/attrib_copyright_license/index.md). Exact page/license blob identities and source routes are recorded in sources.json. Source files are downloaded or checked out only in scratch; no third-party prose is distributed here. Indicate modifications and preserve license/attribution for any converted publication.

The adaptation removes invisible English source comments and inert mdBook Listing/anchor wrappers, externalizes source-relative links, and keeps the ordinary Markdown prose and fences. MDN's incompatible interactive/specification/compatibility widgets are excluded; reference macros become their displayed plain inline code or “optional” text, and the four excerpts end before the specification section. Source title/frontmatter and attribution are explicit. There is no attempt to execute macros/includes or emulate full upstream sites. The adaptation checks parsed code-block equality during link rewriting and saves adapted hashes/headings. These are search-only excerpts, not deployed versions/translations of our own site.

The [protocol](protocol.md), [queries](queries.json) and [source list](sources.json) were frozen **before** the baseline browser run. Development targets and holdout targets are different source files within each language; both appear in the same searchable corpus. These are manually labeled known-destination tasks, not user logs or exhaustive relevance judgments. Optional heading labels require the exact heading; otherwise any result to the target page counts. Query SHA-256 `a030b2d763a902787ccbf47c609884829d97acf8b4cf8393b5078cfc482efc19`; source manifest `f9c62b667c9d0a88d3bc8e7002834af3fc7ef69f3b21970b9078ba74aa4d436a`; protocol `867b987a0e794fc58d47705418ac521fb6d4b6b6feb722c68f1a78b0159e5d7a`; disposable candidate patch `fbd11096c15a9505761c15443b4362345c081faf4d1b515b7286fa8f174da3a5`. All 41 queries are retained, including misses. No query-specific tuning.

[Native Intl.Segmenter](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/Segmenter) supports locale-sensitive word boundaries; existing word mode retries only when literal lookup is empty. Arabic uses spaces, but optional written vocalization breaks literal substring matching. The [Unicode Arabic script FAQ](https://unicode.org/faq/arabic.html) distinguishes encoded vowel/pronunciation marks from consonantal letterforms. The new retry removes only U+064B–U+0652 and U+0670 in the compared strings, only for an Arabic-letter query after previous lookups are empty. The original title/shortest-block ranker is reused; hamza/madda, other letters, symbols and same-prose-block grouping remain. Words distinguished by optional vowel marks can be conflated; the existing literal rank runs first and the fallback does not claim morphological analysis.

## Ranking results

Top-five counts from the actual Chromium browser search, both bases agree. The existing Japanese and Chinese word behavior is unchanged in the final package.

| Language/split | Tasks | Title | Body | Existing words | Final words |
| --- | ---: | ---: | ---: | ---: | ---: |
| Japanese development | 5 | 2 | 2 | 5 | 5 |
| Japanese holdout | 5 | 3 | 4 | 5 | 5 |
| Chinese development | 5 | 3 | 3 | 5 | 5 |
| Chinese holdout | 5 | 2 | 2 | 4 | 4 |
| Arabic development | 6 | 1 | 1 | 1 | 6 |
| Arabic holdout | 7 | 2 | 3 | 3 | 7 |

All four Arabic and four CJK negatives return zero results in every evaluated mode. Arabic first-place results improve 4/13→12/13; the word “متغيرات” returns the chosen match chapter third of five plausible results. Japanese error propagation finds the related shortcut heading first and the specified heading second. Mixed Chinese `基本类型Object.keys()` remains zero because the existing punctuation-bearing token is deliberately not relaxed. The frozen Arabic dev and holdout acceptance gate (at least two new top-five destinations in each) passes. All 64 protected successful/CJK/negative checks across mounts have exactly the same full order. This reports known-target ranks and explicit negatives, not a human judgment of all returned hits or an overall search win.

The actual final separately installed 0.43.0 package reproduces all 328 experimental query count/rank/full-order rows exactly. It uses one separate Arabic word asset, including regional tags and localized/unlocalized forms, while the ordinary title, body and non-Arabic word scripts remain byte-identical. No Lume.js runtime changes or new dependency/setting.

## Browser and delivery proof

Node 24.24.0, Chrome headless shell 156.0.8078.4 sandbox, Playwright 1.64.1, actual Lume.js2.8.0 authored search UI. Two mounts, 47 reading pages (12 distinct sources reused in the 9 language/mode scopes plus introductions and two-page synthetic archive). 24 enhanced JS-on contexts and 12 JS-off native lists. Each input uses the actual Lume-bound search, two animation frames before reading results; Clear restores full order and native search input focus. Ten journeys with a result on the chosen first query activate a real result by keyboard and verify Back restores the query. All list links stay inside their collection. The additional watcher proves a real current match heading is absent from the archive, not only a globally absent query. JS-off lists remain usable at 320 CSS px; reading pages load no script. Actual RTL metadata and keyboard/native input were checked, not screen reader/WebKit or all WCAG requirements.

The static package builds 67→68 files per mount, exactly one new Arabic script. Only the Arabic word current/archived index script URLs change among existing files; all other files, including title/body scripts, Japanese/Chinese word scripts, reading HTML, styles and shared runtime, are byte-identical. Across actual installed serve (including one prerendered Arabic route), 262 public GET and 262 HEAD checks compare all output bodies/status/lengths to static files. No outside query requests, page runtime errors or generated query-network calls. The optional watch proof adds a synthetic marked-prose line to a real Arabic chapter: the unmarked query finds it, invalid Markdown link retains last-good search/output, restoration returns all 68 exact files at either base. Observed rebuild samples 684/323 ms, not a speed benchmark.

On the actual self-site using identical current input, both packages produce all 32 matching files at / and /lume-docs/, including 30 public GET/HEAD per serving mode and 16 reading/counter contexts. The version's new guide/release text is intentionally different from the earlier source, and the historical search heading bookmark is retained. 132 full tests and both own-site check/build mounts passed. The older 403-page historical corpus was not freshly rebuilt for this change; no generalized ranking or output claim outside the checks.

## Cost

Actual gzip/Brotli compressed HTTP asset-body measurements using cacheable local static-host simulation (not serve's no-store behavior), root Arabic word search:

| | 0.42.0 | 0.43.0 |
| --- | ---: | ---: |
| Cold gzip search HTML | 17,895 B | 17,898 B |
| Cold gzip scripts including shared runtime | 8,451 B | 8,629 B |
| Cold Brotli search HTML | 15,149 B | 15,159 B |
| Cold Brotli scripts | 7,535 B | 7,690 B |
| Same-scope warm resource transfer | 0 B | 0 B |

New Arabic localized app alone: 8,941 raw / 3,340 gzip / 2,892 Brotli bytes; generic word app remains 8,382 / 3,162 / 2,737. At both bases, after a warmed Japanese search, the old shared word app transfers zero script bytes on switching to Arabic; the new separate Arabic app transfers 3,640 browser-reported bytes (gzip body plus headers) once. Return to Japanese and visit an Arabic archive reuse cached scripts. Whole generated root site grows 1,268,573→1,277,520 raw, 368,721→372,066 independently gzip-compressed, 304,866→307,778 Brotli. These sum every generated file, not bytes a reader downloads per route.

Arabic word interactions have 26 index rows. Measured median input+two-frame wall times root 29.08→28.81ms, subpath 42.07→29.12ms; p95 root 39.26→42.72ms, subpath 51.14→44.74ms. The entire Arabic query+clear sample CDP TaskDuration root 215→273ms, subpath 288→228ms; final JS heap samples are mixed, not peak memory. Single ordered build samples root 541→502ms, subpath 411→421ms. These small noisy samples do not establish a speed, CPU or memory improvement or large Arabic index scalability. The package tar is 290,255→291,180B (+925B); the shared browser runtime is unchanged.

## Reproduce

Use separate installed baseline 0.42.0 (b63e86a) and candidate 0.43.0 packages. Download only the exact pinned source files from sources.json into RAW/ja and RAW/zh-CN with their repository-relative paths; put the MDN licensing page at RAW/license/files/en-us/mdn/writing_guidelines/attrib_copyright_license/index.md (blob feb38e6). Use a detached Arabic checkout at f01222ab. Verify rights and the exact blobs; do not publish the scratch fixture.

```sh
node benchmark/multilingual-search/prepare.mjs CORPUS RAW ARABIC_CHECKOUT
node benchmark/multilingual-search/candidate.mjs DISPOSABLE_COPY_OF_BASELINE_PACKAGE
node benchmark/multilingual-search/probe.mjs CORPUS EXPERIMENT_DIR OLD_PACKAGE DISPOSABLE_COPY_OF_BASELINE_PACKAGE PLAYWRIGHT_ENTRY CHROME_BIN > experiment.json
LUME_MULTILINGUAL_PRODUCT=1 node benchmark/multilingual-search/probe.mjs CORPUS FINAL_DIR OLD_PACKAGE NEW_PACKAGE PLAYWRIGHT_ENTRY CHROME_BIN > installed.json
node benchmark/multilingual-search/summarize.mjs experiment.json installed.json RESULT_DIR
node benchmark/multilingual-search/watch.mjs CORPUS WATCH_DIR NEW_PACKAGE PLAYWRIGHT_ENTRY CHROME_BIN
node benchmark/multilingual-search/cross-locale.mjs FINAL_DIR PLAYWRIGHT_ENTRY CHROME_BIN
node benchmark/ssr-09-closure/own.mjs . OWN_DIR OLD_PACKAGE NEW_PACKAGE PLAYWRIGHT_ENTRY CHROME_BIN
```

The evidence directory contains raw rank/orders, timing/transfer/hash inventories, source adaptation, watch, cross-locale and own-site receipts; private local output path strings are omitted. The disposable experimental script modifies all generated search app source, but the final product isolates its Arabic-only asset and preserves all prior other script bytes. No mandatory settings, upstream runtime changes or publication.
