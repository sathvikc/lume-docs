# Compare old and new published documentation addresses

`check --all-links` checks links in the current Markdown. It cannot warn that someone bookmarked a route or fragment in a previous release. The existing [promotion guide](../../content/guide/versions.md#promote-a-release-without-losing-bookmarks) explains how to review those changes. This **optional, author-side experiment** makes that review easier without adding a generator command or changing built sites.

## Run the report

Keep the old generated directory as a separate, unchanged snapshot, then build the new source with the same deployment base. Use only complete Lume Docs-owned outputs. Install the explicitly pinned HTML parser in a separate tool project, not as a production site dependency:

```sh
npm install --prefix /abs/tools parse5@7.3.0
node benchmark/bookmark-report/report.mjs \
  /abs/previous/dist-docs /abs/current/dist-docs /project/ \
  /abs/tools/node_modules/parse5/dist/index.js > bookmark-report.json
```

Use `/` for domain-root builds. The report reads `manifest.json`, actual rendered HTML article IDs and `redirects.json` (if present), and verifies the deployment base via the generated stylesheet reference. The manifest alone does not include all title anchors or aliases. The comparison is by **exact directory route and exact ID**, not source filename, heading text, language or semantic similarity. It includes public noindex pages and collection labels, since omission from a sitemap is not access control. It never generates redirects, executes config, rewrites source, follows network links or writes either snapshot. The output distinguishes:

- `retained-page`: the same reading route exists; review `missingIds`, including its old title anchor and aliases. Matching an ID does not prove the topic still means the same thing.
- `removed-page`: neither an exact new page nor an explicit directory redirect exists. `missingIds` lists the old article IDs. New page routes are listed separately; no counterpart is guessed.
- `explicit-redirect-review-delivery`: a validated redirect exists; `matchingIds` and `missingIds` describe **ID availability at its destination**, not guaranteed reachability from the old bookmark. `fixedFragment` records an explicit destination fragment. Test actual host/browser behavior, especially JavaScript-off; use real HTTP redirects when appropriate.
- Previous redirect routes are independently reported as retained, changed, replaced by a page or removed. Their inherited incoming fragments are not inferred.

An exit-zero report can contain removed routes; it is a review, not a deployment gate. Invalid recognized inventories fail rather than silently omitting records. In addition to checking declared routes, the script inventories safe directory paths and their `index.html` files without following symlinks. A definite generated reading page (article plus the exact shared stylesheet base) or generated redirect (noindex, canonical, unique refresh and matching anchor) missing from its inventory is an error. Unknown nonreading index files, assets, search pages and the legacy fallback are not classified as reading pages. A snapshot that loses both a page file and its manifest row cannot be detected this way; callers must supply complete owned outputs. The script checks ordinary files, exact known routes, duplicate/ambiguous article IDs, valid redirect destinations and matching fallback HTML. It limits each read to 16 MiB, total reads per snapshot to 512 MiB, traversal to 100,000 directory entries and 32 levels, each manifest or redirect map to 20,000 entries and total article IDs per snapshot to 200,000. Use trusted local finished snapshots without concurrent modifications; this is not a hostile-filesystem sandbox or comprehensive URL crawler. It does not inventory assets, search, non-article IDs, arbitrary older HTML extensions, external URLs, legacy hash routes or host-managed redirects. Different deployment bases need a separate explicit comparison. No redirect delivery, indexing or semantic compatibility guarantee is implied.

## Real release evidence

[Exact source pins](pins.json): Lume.js MIT v2.2.1 (`7bca6df...`) → v2.3.1 (`08d4828...`), and independent mdBook MPL-2.0 v0.4.10 (`e440094...`) → v0.5.0 (`6bf7fad...`). The selected full Markdown pages are copied unchanged into disposable projects. The two actual Lume.js source moves are the previously reviewed [isReactive and withPlugins topics](../version-topics/README.md). The independent mdBook renderer page changed its heading structure. Omitted linked files were verified at the respective upstream commits and explicitly mapped to their pinned source. The old mdBook renderer has two genuine references to its already-missing `#configuring-preprocessors`; the existing pinned `unavailableLinks` waiver records this separately as an existing source problem, not a new lost bookmark. No source text is redistributed here; preserve each project's license and notices when publishing an adapted copy.

Installed 0.44.4 (package SHA-256 `e04cf8262dc33a93638888b0f2207cfd62c96190b541b01899c0d065cadeb352`), Node 24.24.0 and Chrome 156.0.8078.4. At root and `/project/` the exact report finds the same issues:

| Previous address | Report | Actual native browser |
| --- | --- | --- |
| `/docs/api/core/isReactive/` | Controlled explicit redirect; all 6 old article IDs exist at new destination | JS-off HTML redirect reaches new article but loses incoming `#example`; direct destination reaches its target |
| `/docs/api/core/plugins/` | Removed route, 31 old article IDs; new withPlugins route listed as added | Old article/heading works, new old-route request is 404 |
| `/old-reactivity/` | Controlled previous redirect route now points to the reviewed new destination | Report checks generated fallback, does not claim inherited fragment delivery |
| `/format/configuration/renderers/#custom-renderers` | Same reading route; 3 IDs retained, 1 missing | Old native target exists, new article has no target for this fragment |

The author chose the controlled isReactive redirect and deliberately left the other moved route unmapped to demonstrate actionable missing addresses. The report did not infer either semantic mapping. Actual JS-off browser checks deliberately separate route arrival and fragment availability. The two real old/new release pairs generated eight complete static snapshots; their file hashes remain unchanged after comparison and browser use. All eight valid check/build sequences succeed with the separately recorded historical warning. An additional control preserves exact accented `Café` IDs across English, French and old noindex routes; an explicit alias keeps an old heading, and a percent-encoded fixed redirect is recognized. Ten altered-snapshot controls reject traversal, duplicate route, unrelated/encoded path, symlink, incorrect base, malformed/foreign/mismatched redirect and ambiguous duplicate article ID. The actual CLI report output equals the verifier report. No generator change or new historical/watch behavior is claimed.

## Inventory omission correction

An independent check removed only the `/fr/` row from a disposable new manifest while leaving its generated article untouched. The original report incorrectly returned `removed-page` with two missing IDs. The corrected report rejects that snapshot (`Reading page missing from manifest: /fr/`) and an empty manifest. It also rejects a missing or empty redirect map when a generated redirect file remains, ambiguous refresh markup, mismatched anchor, a symlink directory or index, excessive depth and an oversized index. An unrelated nonreading index and ordinary assets leave the report unchanged; actual installed legacy/search/404 and `/index.html/` directory-route outputs are accepted. All prior real-release/mount rows, prior ten negative controls, valid locale/alias/noindex control and actual CLI output replayed exactly, with all eight original output snapshots unchanged. The original receipt remains untouched; see [correction results](correction-results.json) and the [additional controls](correction.mjs). No package change.

A later peer check added a second refresh with uppercase `http-equiv="REFRESH"`; the first correction incorrectly counted only the lowercase one. The report now follows [HTML keyword semantics](https://html.spec.whatwg.org/multipage/links.html): ASCII case-insensitive `http-equiv` keywords and ASCII-whitespace-separated `rel` tokens on HTML elements. It rejects duplicate refresh or canonical elements regardless of casing or additional rel tokens, while accepting a single equivalent marker. The same keyword handling is used for the generated stylesheet and robots markers when identifying omitted routes. The required generated refresh content and fallback anchor still match exactly; this is not a general refresh-content parser. Nine additional disposable-snapshot controls passed, including nonkeyword punctuation/whitespace and inert template negatives, mixed-case orphan detection and valid single-marker positives. The original ten plus omission ten controls and all real-release/browser rows replayed exactly; all eight snapshots remained unchanged. See [keyword correction results](keyword-results.json) and [controls](keyword-controls.mjs).

## Replay the proof

Retrieve the selected source files listed in `pins.json`, preserving the `lume-old`, `lume-new`, `book-old`, `book-new` directory layout beneath a scratch source folder. The verifier checks selected Git blobs before copying. Omitted-file blob IDs are recorded for separate review. Install the approved package and the optional parser in an isolated project, then pass local Playwright and Chromium:

```sh
node benchmark/bookmark-report/verify.mjs SOURCE EMPTY_WORK INSTALLED_LUME_DOCS PARSE5_ENTRY PLAYWRIGHT_INDEX_MJS CHROME
```

[Results](results.json) preserve the exact build diagnostics, output hashes, classifications and browser controls. This is a reusable proof-of-concept script, not a new supported generator API. The normal package bytes and default build path remain unchanged. Re-run the additional controls against the completed original verifier work directory: `node benchmark/bookmark-report/correction.mjs ORIGINAL_WORK EMPTY_CORRECTION_WORK INSTALLED_LUME_DOCS PARSE5_ENTRY`. The keyword controls likewise use `node benchmark/bookmark-report/keyword-controls.mjs ORIGINAL_WORK EMPTY_KEYWORD_WORK PARSE5_ENTRY`.
