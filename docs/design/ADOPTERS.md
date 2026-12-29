# Real documentation source checks

This is a history of small tests against real documentation sites, not a compatibility list. The first test below was run on December 24, 2026. The log keeps the original inputs, limits and results.

To replay the current external-site check, run `npm ci` and `node examples/external-docs/verify.mjs`. It uses curl to fetch only the listed source files and licenses by commit, checks their Git blob hashes, and deletes the copies and generated site when it exits. The repository does not include those copies.

| Actual source | What ran | Result at / and /test/ |
| --- | --- | --- |
| [Starlight](https://github.com/withastro/starlight/tree/4b250bebc7146f03b176b48d500cef94f449d1e0/docs/src/content/docs/reference), MIT [license](https://github.com/withastro/starlight/blob/4b250bebc7146f03b176b48d500cef94f449d1e0/LICENSE) | Frontmatter and Overrides reference (two source pages), titles authored in YAML, descriptions, grouped nav, nested headings, actual code blocks, cross-page links | 2 pages, 62 headings, 20 local/external link destinations adapted |
| [VitePress](https://github.com/vuejs/vitepress/tree/82705dd4c47e349ca05fab497283b5fa618f43b7/docs/en/guide), MIT [license](https://github.com/vuejs/vitepress/blob/82705dd4c47e349ca05fab497283b5fa618f43b7/LICENSE) | Routing and Asset Handling guide (two source pages), descriptions in YAML, title from H1, non-Markdown-suffix links, grouped nav, headings, code | 2 pages, 20 headings, 12 local/external link destinations adapted |

The verifier stores exact paths, Git blob SHAs and license SHAs. It uses an
explicit two-page navigation config and preserves source route names; the
selected entry is the first page in each collection, not an invented homepage.
Only parsed Markdown link/definition destinations are changed: links to
selected local pages map to their directory routes and other relative URLs
map to the upstream public site. This is an **example import adaptation**, not
general-purpose link migration. The core still checks the resulting local
route/fragment graph and does not disable validation for omitted pages.
Outside site links are not independently fetched in this test.

## What is and is not supported

Actual YAML title/description now work without converting the prose or adding
duplicate headings. Metadata from VitePress `outline: deep` and Starlight
`tableOfContents` is ignored, not replicated. Raw embedded HTML remains
sanitized/dropped; VitePress containers remain literal rather than becoming
styled callouts. Code fences remain readable without JS but upstream special
highlight flags and Vue demos are not executable. The test asserts code block
counts, authored titles, description, heading count, expected navigation
routes and both base paths, not screen-pixel parity or full-site migration. Optional browser run with
`LUME_BROWSER_TOOLS=/path/to/tools CHROMIUM=/path/to/chromium node examples/external-docs/verify.mjs`
also passed all four pages at both bases, 320px and 1280px, JavaScript disabled,
with no horizontal page overflow, current navigation link, keyboard skip link,
and no page scripts. Chromium 158; browser tools are separate dev tools.
Links in raw HTML are not adapted. No arbitrary config, MDX or plugin code
is run.

The two different authoring conventions justify opt-in YAML metadata, not a
general parser plugin or complete replica. Add nested navigation and accessible
per-collection search on broader actual page collections next; investigate
safe callouts and explicit public-route mapping when another corpus requires
them. Keep draft content isolated until the generator has a tested production
exclusion and preview contract. Further format adapters and the optional
Git-backed authoring portal remain separate work as described in
[compatibility roadmap](COMPATIBILITY.md).

### 0.10.0 landing metadata check

Run `node examples/external-docs/verify-home.mjs` from the checkout.
The check fetches exactly the VitePress and Starlight homepage source at
the pinned commits above, verifies the Git blobs
`93f8f3f6a7f71a224003d39062a384494f9c91f7` and
`a2c4611be94640c1f7da52edeb36b21173cf106e`, and checks the same pinned
MIT licenses. It adapts only the title, description, tagline, action
links and VitePress feature text. The original external destinations are
resolved against their respective official sites, and a synthetic local
guide checks navigation at root and subpath. It does not copy upstream
prose into this repository, execute Starlight's MDX, import graphics or
claim a full homepage migration. The same optional `LUME_BROWSER_TOOLS`
and `CHROMIUM` variables enable JS-free browser navigation between the
two collections, including at 320 and 1280 pixels in both color modes.

## 0.11.0 example source downloads

Lume.js main commit `d03d08b05336e83635b9eafefc8f39daddde182f`
lists eleven public demos. The importer checks this list against the pinned
catalog declaration and excludes the test fixture. It copies the original HTML
and JS for each demo and their shared CSS (23 exact files). The generated
catalog has 12 documentation pages. The files are **not** executable output;
the existing live demos are explicit outbound links and may reflect newer code.
We did not visit or execute those live pages as part of this migration test.

`verify-examples.mjs` uses the installed CLI. It validated all 23 SHA-256
hashes at each mount, plain-text and nosniff headers, 404s at active-file
paths, all 88 demo page navigations (11 × 2 mounts × 2 screen widths × JS on/off),
keyboard download and original filename/bytes, the catalog search link,
no remote asset requests, no embedded script or iframe, and a separate local
Python cookbook pattern. Browser coverage was Chromium at 320/1280 CSS pixels;
physical mobile Safari and external hosting MIME behavior were not tested.
No playground, demo bundler, third-party code copy, or automatic import of
arbitrary public folders was added.

## 0.18.0: MkDocs and Docusaurus layouts, and format boundaries

An additional check covers two documentation projects beyond Lume.js,
Starlight and VitePress. Source and license files are pinned and checked by
Git blob SHA. It reads upstream code/configuration only as text, does not
run it, does not include third-party content in this repository, and deletes
its temporary test projects on completion.

| Actual source | Inspected layout and license | Executed result |
| --- | --- | --- |
| [MkDocs at 2862536](https://github.com/mkdocs/mkdocs/tree/2862536793b3c67d9d83c33e0dd6d50a791928f8/docs) | [BSD 2-Clause license](https://github.com/mkdocs/mkdocs/blob/2862536793b3c67d9d83c33e0dd6d50a791928f8/LICENSE), `mkdocs.yml`, grouped YAML nav, `literate-nav` README navigation, Markdown extensions, Python hook and API-doc plugins | Three actual Markdown pages, `getting-started.md`, `user-guide/writing-your-docs.md`, `user-guide/deploying-your-docs.md`. Exact unadapted subset fails at the omitted `user-guide/installation.md` link. Explicit nested navigation plus link adaptation succeeds at both mounts: 3 pages, 30 indexed headings, 43 code blocks, 2 adapted local targets and 20 adapted outbound destinations. Six original screenshots are explicit pinned source links instead of embedded images. |
| [Docusaurus at b16da5f](https://github.com/facebook/docusaurus/tree/b16da5fee040d9bf62e1daedd79f1031c0a6690d/website/docs/guides/markdown-features) | [CC BY 4.0 docs license](https://github.com/facebook/docusaurus/blob/b16da5fee040d9bf62e1daedd79f1031c0a6690d/LICENSE-docs), [MIT code license](https://github.com/facebook/docusaurus/blob/b16da5fee040d9bf62e1daedd79f1031c0a6690d/LICENSE), `website/sidebars.ts`, nested categories, generated index, MDX frontmatter `id`/`slug` and imported React components | Two actual `.mdx` pages (`markdown-features-admonitions.mdx`, `markdown-features-react.mdx`), tested individually at both mounts. All 4 checks reject the unsupported file; no content execution, partial MDX conversion or parity claim. |

MkDocs's intermediate import uses the existing explicit navigation and route
options; it does not parse the upstream `mkdocs.yml` or execute any of its
hooks/plugins. Only parsed link destinations are changed, plus six inline
image references replaced by source links (not copied or downloaded as
images). Out-of-scope documentation routes point to the upstream public site;
external destinations were not visited or independently checked. The actual
in-scope cross-page anchor is checked. Tests verify code counts, page titles,
manifest, expected navigation, mounted internal routes and script-free
reading page markup, not visual parity or every upstream feature. Existing
Markdown source may include examples of special dialects *as code*, which
does not establish support for their execution.

In original synthetic fixtures, `.markdown`, `.mdx`, `.mdoc`, `.rst`,
`.adoc`, `.html` and `.json` are each rejected at root and subpath (14
negative tests); colon callouts and imports in `.md` remain literal, and a
raw script is removed. `draft: true` with frontmatter enabled is rejected at
both mounts. These were the limits of 0.18.0; later `.markdown` recognition applies only to ordinary Markdown. They are not recommendations to
rename files to `.md` and silently lose semantics.

The installed 0.18.0 CLI also ran `preview --watch` on the three adapted
actual MkDocs pages at root and `/test/`: initial loopback HTTP output,
invalid edit retaining the exact previous HTML, corrected edit rebuilding
with the new content. No browser rerun in this environment (Chromium's
system wrapper had no underlying executable); no mobile visual check,
original upstream site rebuild or real authoring portal test was performed.

Reproduce from the checkout after `npm ci`:

```sh
# Set this to the CLI in an isolated installation of npm pack's tarball.
LUME_INSTALLED_CLI=/absolute/project/node_modules/lume-docs/src/cli.js \
  node examples/external-docs/verify-format-layouts.mjs
```

The script fetches only the pinned paths in its source table over public
GitHub raw URLs, verifies their SHA-1 Git object IDs, and includes the three
license texts in that verification. To rerun without external downloads,
`LUME_UPSTREAM_ROOT` can point to an already retrieved matching tree using
`owner/repo/path` layout; the same hash checks apply. If no CLI is set,
verification uses the checkout source instead. Actual 0.18.0 checks used an
isolated local tarball installed offline and the locally retrieved pinned
files. No new core features or dependency changes
were needed. The [updated compatibility roadmap](COMPATIBILITY.md) prioritizes
an import inventory and precise diagnostics before more format processors;
it also separates optional local/Git editing from the static generator.

## 0.19.0: source inventory for selected MkDocs and Docusaurus pages

The same pinned source objects and licenses from the preceding experiment
are used by `examples/external-docs/verify-format-layouts.mjs`. Against an
installed 0.19.0 package, `inspect --json` classifies the three unadapted
MkDocs `.md` files as Markdown candidates and reports 29 file-like reference
findings to targets outside that *selected* subset. It does not claim 29
broken links in the complete upstream site. After the explicit adaptation,
those selected files have zero missing-source-reference findings. The report
is identical at `/` and `/test/` because configuration is never read. The
verifier checks the source text before and after inspection. The adapted
three-page build/check and watched preview still work; both actual
Docusaurus `.mdx` files are classified as unsupported documents without
parsing their bodies, and the configured build check still rejects them.
This verifies a migration preflight, not automated conversion or complete
loss detection. No external text or graphics are committed.

The ordinary three-page package documentation fixture built to eight files
at each of `/` and `/test/`; all eight files were byte-identical to the
installed 0.18.0 package's corresponding output. The source test suite
includes selected-folder isolation, no config execution, deterministic JSON,
unsupported suffixes, invalid metadata/UTF-8, size limits, case-sensitive
references, fenced examples, hidden entries, explicit traversal and symlink
refusal. These are targeted checks, not a browser or entire upstream site
migration test.

## 0.20.1 — separate Lume.js 2.8 release smoke

Lume.js v2.8.0 was released at
[`d1cb63c`](https://github.com/sathvikc/lume-js/tree/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd).
The release tag and main were the same commit when checked on December 24,
2026. Both the [npm publication](https://github.com/sathvikc/lume-js/actions/runs/51478318490)
and [Pages deployment](https://github.com/sathvikc/lume-js/actions/runs/51478318671)
completed. The upstream build generated 403 documentation pages across ten
released versions, with v2.8.0 at `/docs/` and v2.7.0 at `/docs/2.7/`;
there is no separate next version at that snapshot.

The [separate importer and static verifier](../../examples/lume-js-docs/README.md#separate-released-site-smoke-test-v280)
reuse the original importer, version catalogue and split changelog. The
historical v2.7.0/d03d08b fixture and its search benchmark remain pinned.
Running the historical importer before and after the example changes
produced byte-identical source files, configuration and manifests.
The newer fixture copies the released Markdown bytes, not regenerated text.

At both the domain root and `/lume-js/`, the installed CLI checked and built
406 pages (403 source docs, version catalogue, two changelog pages).
The static verifier compared all source hashes, 2,630 code blocks,
3,561 original heading IDs, 4,030 version-switch links, 3,996 unique local
URLs, 1,428 upstream article links to docs/changelog, 46 exact upstream
redirects and 26 release-note entries. The three documented missing v1.0.0
links remain explicit. It checked installation's v2.8.0 pin and readable
versus minified CDN guidance, the v2.7.0 pin in historical docs, the new
`bindLive()` cleanup and `on()` listener wording, both tutorials' full
CDN URLs (the source uses `@2`), and the 2.8.0 changelog anchor.

This is a released docs-route smoke test, not a full site migration.
No interactive demo, home page, search ranking, browser layout, visual
accessibility or link availability outside the generated site was tested.
The browser executable was unavailable. No runtime, dependency or package
version change was necessary.


## 0.21.0 — optional prose search

The separate v2.8.0 release fixture and pinned six-page SSR corpus were used for 48 frozen, manually judged developer queries. Current title/heading lookup missed many task phrases although the source contained relevant prose. An optional literal body-block matcher improves this sample while keeping the title/heading matches ahead of body matches. On the confirmation split, judged first-result and top-five coverage goes from 3/21 to 16/21 with no existing top-five loss; all three negative controls remain empty. Development top-five goes from 4/21 to 18/21. These are manually specified known-answer destinations, not observed user preferences or exhaustive relevance judgments. The earlier 36-query search benchmark is untouched, and the newer release fixture is separate. Body search is not default, excludes fenced code, does not implement typo tolerance, and enlarges the search page. Browser rendering, keyboard behavior and latency remain unverified. Reproduction and raw outcomes: `benchmark/body-search/README.md` in the repository.


## 0.22.0: GitHub-style alerts in two more real documentation projects

[GitHub's alert syntax](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax#alerts) defines five named blockquote markers. [Microsoft's Markdown reference](https://github.com/MicrosoftDocs/Contribute/blob/main/Contribute/content/markdown-reference.md) uses the same vocabulary; [Coder's documentation](https://github.com/coder/coder/blob/f9b64ee6a824bb7fd7d986f081e340ba7df1e52b/docs/.style/style-guide/formatting.md) also uses it. Actual article source made the migration gap concrete: 0.21.0 renders the marker literally inside ordinary quotes.

| Pinned original sources | Verified at both / and /test/ |
| --- | --- |
| [Coder f9b64ee](https://github.com/coder/coder/tree/f9b64ee6a824bb7fd7d986f081e340ba7df1e52b/docs), [AGPL v3](https://github.com/coder/coder/blob/f9b64ee6a824bb7fd7d986f081e340ba7df1e52b/LICENSE). Feature stages and IdP sync. | 2 articles, 6 converted notes, 31 headings, 32 code blocks; 24 out-of-scope link targets adapted including five image links. |
| [PowerShell-Docs 7fc681d](https://github.com/MicrosoftDocs/PowerShell-Docs/tree/7fc681d1cd5cfb1a3129621e5be5d53fcee80f66/reference), [CC BY 4.0 prose](https://github.com/MicrosoftDocs/PowerShell-Docs/blob/7fc681d1cd5cfb1a3129621e5be5d53fcee80f66/LICENSE.md), [MIT code](https://github.com/MicrosoftDocs/PowerShell-Docs/blob/7fc681d1cd5cfb1a3129621e5be5d53fcee80f66/LICENSE-CODE.md). Installing a PowerShell Module and Start-Process. | 2 articles, 4 converted notes/important alerts, 2 list-nested alert markers left literal, 54 headings, 40 code blocks, 25 adapted out-of-scope link targets. |

Run the reproducible pinned-source verifier from this checkout after `npm ci`:

```sh
LUME_BASELINE_CLI=/path/to/installed-0.21.0/src/cli.js \
LUME_INSTALLED_CLI=/path/to/installed-0.22.0/src/cli.js \
node examples/external-docs/verify-alerts.mjs
```

The script records all seven source and license Git blob SHAs and optionally reads an already downloaded tree from `LUME_UPSTREAM_ROOT` using the owner/repo/path layout. No upstream prose, images or executables are committed; downloads stay in a temporary project. All four original source files retain their alert bodies and code. Only parsed link destinations are adapted: selected local paths remain checked and out-of-scope destinations become explicit upstream links. Five original Coder inline image references become links to their source rather than embedded copies, and 14 raw markup nodes are present in that selected source (not full source-to-upstream visual parity). No upstream configuration, plugins or code are executed. External URLs are not independently fetched by the verifier.

At each mount, disabled 0.22.0 output is byte-identical to all nine generated files of the installed 0.21.0 package for each project. With callouts enabled, ten top-level alerts are replaced by generated labeled asides; replacing only these wrappers with their original quote markup reproduces the complete baseline page byte-for-byte, and the manifest remains identical. Two real list-nested PowerShell alert markers intentionally remain literal. Real loopback GET responses match built files, HEAD returns the appropriate MIME type and 404 remains correct; served CSS includes only the explicit opt-in feature. No browser visual or mobile/device claim. Synthetic tests cover the other fixed markers, escaped and nested literals, code, collection override, broken or traversal links, unsafe URL and raw markup. This is a safe, intentionally small Markdown dialect, not general directive or MDX support.

## 0.22.0: a real reStructuredText migration without executing Sphinx

The first non-Markdown experiment uses four actual [Requests documentation files at 76dfda3](https://github.com/psf/requests/tree/76dfda3dbbe33933fa68700320ad889a3b97aa6a/docs), with the pinned [Apache-2.0 license](https://github.com/psf/requests/blob/76dfda3dbbe33933fa68700320ad889a3b97aa6a/LICENSE). The separate script records the six exact source/license Git blob IDs and keeps downloads, original sources and converted Markdown in a disposable project. No upstream source prose, code or graphics are committed. It uses the existing installed 0.22.0 generator, not a new RST parser.

The [Pandoc 3.1.11.1](https://pandoc.org/MANUAL.html) RST reader parses the four pinned files into JSON, with stdin, `--sandbox`, a timeout, an input cap and `--fail-if-warnings`. The explicit, source-specific AST adaptation does not run Sphinx, source examples, configuration, filters, includes, Python imports or remote image requests. Unknown directives/roles or unexpected AST nodes stop the recipe. This is a controlled example, not a safe general-purpose untrusted-format service.

| Actual input | Verified derived content |
| --- | --- |
| [Index](https://github.com/psf/requests/blob/76dfda3dbbe33933fa68700320ad889a3b97aa6a/docs/index.rst) | 6 heading IDs, 1 unchanged code block; one explicitly supplied version substitution; 5 remote badge image/destination pairs become two text links each, not images; 5 toctrees become simple link lists (3 local and 11 outbound entries). |
| [Installation](https://github.com/psf/requests/blob/76dfda3dbbe33933fa68700320ad889a3b97aa6a/docs/user/install.rst) | 3 heading IDs, 4 unchanged code blocks; explicit `install` RST label preserved. |
| [Quickstart](https://github.com/psf/requests/blob/76dfda3dbbe33933fa68700320ad889a3b97aa6a/docs/user/quickstart.rst) | 16 heading IDs, 34 unchanged code blocks; 6 reference-role instances, 11 Python symbol role instances, 3 labeled ordinary quote blocks and one visible module-context paragraph instead of generated module inventory. |
| [Authentication](https://github.com/psf/requests/blob/76dfda3dbbe33933fa68700320ad889a3b97aa6a/docs/user/authentication.rst) | 8 heading IDs, 6 unchanged code blocks; one Python symbol role and nine title-reference spans adapted to ordinary formatting. |
| [Community updates](https://github.com/psf/requests/blob/76dfda3dbbe33933fa68700320ad889a3b97aa6a/docs/community/updates.rst) | **Not converted:** actual `include` of an external history file was refused before Pandoc ran. No partial page is published to pretend a successful import. |

The installed CLI rejects the untouched RST index at both mounts. After the explicit conversion it checks and builds 4 pages at both `/` and `/test/`. The verifier compares all 33 Pandoc-derived heading IDs (including the four named RST labels), all 45 parsed code blocks byte-for-byte except a renderer-added final line break, the complete whitespace-normalized visible article text against the adapted AST, 6 mapped local and 66 expected outbound link occurrences including source/license attribution, no rendered images/scripts/iframes and actual loopback GET/HEAD/404 responses. External URLs are not exhaustively fetched. Seven synthetic negative source inputs (absolute and remote includes, raw, autodoc, literalinclude, file-bearing directive option and unknown role) and two unexpected AST node fixtures are refused in addition to the actual include page.

Losses are explicit: source badges are links, not displayed counters; toctrees are link lists, not a complete Sphinx resource/navigation tree; the version is a reviewed fixed value (2.34.2), not a build-time substitution; module context is labeled text, not a symbol inventory; title references become emphasis. Python-domain and out-of-scope page links use deliberately mapped public upstream destinations rather than local generated inventories. Pandoc-generated IDs are checked, not assumed equivalent to every independently generated Sphinx anchor. The recipe does not establish visual parity, complete upstream content parity, generic safety or browser behavior.

Run from the checkout after `npm ci` using Python 3 and the tested Pandoc version:

```sh
LUME_INSTALLED_CLI=/absolute/project/node_modules/lume-docs/src/cli.js \
  python examples/external-docs/verify-rst-adoption.py
```

The script retrieves only the pinned public source paths; use `LUME_UPSTREAM_ROOT` to read an already retrieved matching `owner/repo/path` tree without downloading. The actual check used the clean installed package and locally retrieved, hash-checked source files. Both the source and build remain temporary. Browser/assistive-technology checks were not run. Native .rst and AsciiDoc remain unsupported: adopting a different format needs explicit conversion and loss accounting, not just changing its extension. See [format decisions](COMPATIBILITY.md#follow-up-restructuredtext-adoption-at-0220).

## 0.23.0: real French and Arabic documentation

The pinned translated Rust Book chapters establish a concrete missing setting: the 0.22.0 output declares French and Arabic content as English and has no document direction option. The actual source is dual licensed under MIT and Apache-2.0 in each repository. No translated source pages or third-party code are committed. The [verifier](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/examples/external-docs/verify-language.mjs) records exact source and license blob IDs and only downloads them to a temporary project; it can alternatively read matching local snapshots.

| Actual source | Checked content |
| --- | --- |
| [French Rust Book `42bfcc8`](https://github.com/jimskapt/rust-book-fr/tree/42bfcc8ccea02a1272e5fda936dd593b88361b80/FRENCH/src) (`FRENCH/src`, not the English `src`) | Hello World and Hello Cargo: 21 parsed code blocks, 3 out-of-scope relative references adapted. |
| [Arabic Rust Book `f01222a`](https://github.com/Khaled-Ghallab/book-rust-ar/tree/f01222ab7c286f478053bd39b762f3c8603e85f3/src) | Same two chapters: 21 parsed code blocks, 5 out-of-scope relative references adapted. |

The recipe sets the chapter title from the first parsed heading, uses ordinary independent collections (`versioned: false`), adds source and license attribution, and maps eight out-of-scope mdBook `.html` links to pinned GitHub source files, without claiming their original upstream fragments. It retains all 42 parsed code-block values and records the 26 raw non-comment markup nodes in the input (mdBook listing/caption/old anchor markup is not preserved by the existing sanitizer). No original configuration, scripts or examples execute. The sample is limited to these four pages, not complete translations or mdBook parity.

Using clean installed 0.22.0 and 0.23.0 CLI packages, all 12 output files matched byte-for-byte with language options disabled at `/` and `/project/`. With explicit French `lang: 'fr', dir: 'ltr'` and Arabic `lang: 'ar', dir: 'rtl'`, all four document openings declare the correct attributes, all 42 rendered code blocks still match the previous article output after removing the deliberate LTR attributes from Arabic code blocks, and the 26 rendered headings, article text, local fragment links and all other article bytes are preserved. Two static search pages retain exactly their prior index data/links except result-language/direction attributes; non-content output including CSS, manifest and 404 is unchanged. Six actual loopback GET responses at each deployment mount match the built HTML bodies exactly; six HEAD requests return status 200 and the HTML MIME type. A missing route returns 404 at each mount.

The existing 17-page Lume Docs site matched all 27 generated files at `/` and `/example/` before public documentation changes. The full historical Lume.js 2.8 release fixture also retained exact output over 459 files at both `/` and `/lume-js/`. Its established verifier passed at both `/` and `/lume-js/`: 403 upstream source pages, 406 generated documentation pages, 2,630 code blocks, 3,561 upstream heading IDs, 4,030 version links, 3,996 local URLs, 1,428 upstream article links, 46 redirects, 3 historical unavailable links and 26 release notes. No new dependency or client script.

```sh
LUME_BASELINE_CLI=/absolute/old/node_modules/lume-docs/src/cli.js \
LUME_INSTALLED_CLI=/absolute/new/node_modules/lume-docs/src/cli.js \
node examples/external-docs/verify-language.mjs
```

The optional `LUME_LANG_ROOT` directory contains `fr/` and `ar/` subdirectories with the two pinned page roles and `LICENSE-APACHE` / `LICENSE-MIT` in each. No browser or assistive-technology session was used; this verifies HTML metadata, localized result entries, static output and local HTTP delivery, not visual mirroring, full localization, translated labels, multilingual search accuracy or accessibility certification.

## 0.23.1: generated English label follow-up

The five language regressions pass against both the checkout and the installed 0.23.1 package. They check English leaves in non-English and explicitly RTL pages (including English RTL), generated callout-label attributes without changing authored emphasis/body, and localized version fallback links without relabeling collection names. The complete suite passes 58 tests. The four pinned Rust Book pages and two search pages pass the installed 0.23.0/0.23.1 verifier at `/` and `/project/`: 12 default files unchanged per mount; 42 code blocks, 26 rendered headings, six exact GET bodies and six HEAD status/MIME checks plus a missing-route 404. The 27 default own-site generated files matched before documentation updates; all 459 files in the 406-page Lume.js release corpus remain byte-identical at both `/` and `/lume-js/`. No additional dependencies, client scripts, browser or assistive-technology testing; only the named generated leaf labels receive the additional metadata.

## 0.24.0: finding Japanese documentation without spaces

A pinned, dual-licensed Japanese Rust Book sample at [5092e539](https://github.com/rust-lang-ja/book-ja/tree/5092e5395bf32a65b277c3b1cc1a81ba288c7d46) exposed compound queries missed by literal whitespace-separated lookup. Six real chapters, 48 result rows, plus the previous four French/Arabic chapters (26 rows) were rebuilt using the installed CLI. The optional word fallback improved first-five targets from 3 to 6 of 7 development and 3 to 10 of 10 confirmation queries, with all five Japanese negatives empty and all six FR/AR controls unchanged. Existing body-mode output was byte-identical at both tested bases. Japanese index overhead was 16 gzip bytes and the new script was 381 gzip bytes larger. No new dependency or network request. See [the benchmark, exact pins and reproduction](https://github.com/sathvikc/lume-docs/tree/evolution/lume-docs/benchmark/locale-search); the query set is hand-authored, not user logs, and the Node DOM model is not a browser test.

Existing search modes were also byte-identical in the full Lume.js release fixture at both mounts: 459 files with search disabled; 470 files each with title or body search. All 60 tests passed and the 17-page own site checked/built at both bases. The shipped package adds one opt-in client file.

## 0.25.0: two real locale dictionaries and accessibility defaults

The message adoption mode of the [pinned language verifier](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/examples/external-docs/verify-language.mjs) uses the same two Arabic Rust Book chapters as 0.23.0 and the corresponding two [Japanese chapters at 5092e539](https://github.com/rust-lang-ja/book-ja/tree/5092e5395bf32a65b277c3b1cc1a81ba288c7d46/src), dual-licensed [MIT](https://github.com/rust-lang-ja/book-ja/blob/5092e5395bf32a65b277c3b1cc1a81ba288c7d46/LICENSE-MIT) or [Apache-2.0](https://github.com/rust-lang-ja/book-ja/blob/5092e5395bf32a65b277c3b1cc1a81ba288c7d46/LICENSE-APACHE). The script checks the two chapter and two license roles for each selected corpus by Git blob SHA (four chapter blobs and four license blobs in total). It reuses the documented source adaptation: nine relative reference targets mapped to pinned source links, source/license attribution added, 26 non-comment raw markup nodes counted, no mdBook execution. No upstream prose/code is committed. Small Japanese and Arabic UI dictionaries are illustrative strings, not claimed native-speaker-reviewed translations.

At `/` and `/project/`, installed 0.24.0 and 0.25.0 build the same 12 default files byte-for-byte. The actual trusted config reads a Japanese JSON file and imports an Arabic JS module, using independent `versioned: false` collections and native-script language links. All four document articles (including 42 code blocks and 26 rendered heading occurrences), both static search result lists, the manifest and stylesheet are byte-identical to the same installed 0.25.0 locale build before message overrides. Generated language attributes, translated UI text, English fallback landmark labels, search status metadata and explicit language links change as intended. Six real GET response bodies equal generated HTML and six HEAD requests verify 200/status MIME per mount; the missing route returns the localized generated 404 body. The separate original French/Arabic mode still passes both mounts, comparing article bytes and normalizing only deliberate English landmark/leaf language metadata.

```sh
LUME_MESSAGES_ADOPTION=1 \
LUME_BASELINE_CLI=/absolute/old/node_modules/lume-docs/src/cli.js \
LUME_INSTALLED_CLI=/absolute/new/node_modules/lume-docs/src/cli.js \
node examples/external-docs/verify-language.mjs
```

Use `LUME_LANG_ROOT` with `ja/` and `ar/` local pinned snapshots to avoid re-downloading. There is no third-party translation request or new runtime dependency. All three search modes retain original optional client behavior; localized clients use a single deterministic substitution of the known status assignment, not an executed message template. The Node DOM model tests nonempty and empty results, localized language/direction, clear/focus and escape/error cases. Six new dictionary/default-accessibility regressions pass against both checkout and installed package; full suite 66 tests. All 27 original self-site output files and 459 historical Lume.js release output files remain byte-identical using installed 0.24.0/0.25.0 at both original mounts (406 existing corpus pages). The updated self-site checks/builds 17 pages at both mounts.

The [WCAG 2.2 contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum) and [non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast) static checks calculate sRGB token ratios: light/dark body text against background 16.41/14.71, muted 6.74/9.88, accent 7.27/10.19; focus accent against panel 6.64/8.40. Tests guard ≥4.5 text and ≥3 focus token contrast, the semantic skip target, navigation/active links, native disclosure, keyboard-reachable scrollable code/table, labeled search control and live status without localization settings. Chromium launch failed because the available launcher points at a missing executable. No browser layout, keyboard focus order in a real browser, screen-reader pronunciation, zoom/reflow, translated-content quality or full WCAG conformance claim. The audit does not cover arbitrary author themes/content or embedded demo internals.

## 0.25.1: untranslated search-heading follow-up

The added regression checks Arabic, Japanese, explicitly RTL English, ordinary English and a single-source site, at root and subpath, including escaped label text and the original English shell/status/client. All 67 tests pass, including the five message tests against the actual installed package. The same pinned chapter verifier with `LUME_SEARCH_LABEL_PATCH=1` compares installed 0.25.0/0.25.1 in Arabic/Japanese and Arabic/French at `/` and `/project/`. Only the two untranslated search HTML pages per mount change: removing their new name spans and query direction reproduces the previous complete generated directory byte-for-byte. The actual Japanese JSON/Arabic JS message-dictionary builds remain entirely byte-identical to 0.25.0. Each source study preserves four articles (42 code blocks, 26 rendered heading occurrences) and verifies six GET bodies, six HEAD status/MIME responses and 404 per mount. All 27 original self-site files and all 459 files of the 406-page Lume.js release fixture remain byte-identical at both previous mounts. No new dependencies or client scripts. No browser or assistive-technology claim.

```sh
LUME_SEARCH_LABEL_PATCH=1 LUME_MESSAGES_ADOPTION=1 \
LUME_BASELINE_CLI=/absolute/old/node_modules/lume-docs/src/cli.js \
LUME_INSTALLED_CLI=/absolute/new/node_modules/lume-docs/src/cli.js \
node examples/external-docs/verify-language.mjs
```

Omit `LUME_MESSAGES_ADOPTION` for the French/Arabic study.

## 0.26.0: directory-generated navigation in two Starlight fixtures

[Starlight at 4958a7d](https://github.com/withastro/starlight/tree/4958a7d78099cb9f0e398e575a2843e138c7efdd) is [MIT-licensed](https://github.com/withastro/starlight/blob/4958a7d78099cb9f0e398e575a2843e138c7efdd/LICENSE). Its [documentation config](https://github.com/withastro/starlight/blob/4958a7d78099cb9f0e398e575a2843e138c7efdd/docs/astro.config.mjs) autogenerates the Reference group, and its [basic starter config](https://github.com/withastro/starlight/blob/4958a7d78099cb9f0e398e575a2843e138c7efdd/examples/basics/astro.config.mjs) mixes an explicit guide with an autogenerated Reference group.

Using the actual installed 0.25.1 and 0.26.0 CLIs, the two real reference pages (Frontmatter, Overrides) produced 10 byte-identical output files at each mount with an explicit or generated group. Adding the pinned third page (Plugins) required no config edit; all 11 generated files exactly matched the old CLI after adding the explicit page. The stale old manifest correctly refused it. The separate starter's two Markdown articles likewise generated all 10 files identically with mixed explicit/generated navigation. Both runs used root and `/project/`, with search enabled. Source configuration, chapters and license blob IDs are verified. The reference subset preserves 190 parsed source code blocks, rewrites 27 out-of-scope link occurrences to their original upstream public routes/fragments, and notes four raw-markup constructs that follow the preexisting sanitizer. It excludes MDX and makes no full-site migration or visual parity claim.

Reproduce from the checkout with Node 20+ and two separately installed packages:

```sh
node examples/external-docs/verify-directory-navigation.mjs /abs/old/src/cli.js /abs/new/src/cli.js
```

Set `LUME_STARLIGHT_ROOT` to the pinned checkout to use local fixtures. The verifier otherwise fetches exact public source files, not upstream code execution. Synthetic tests additionally cover nested directory groups, asset-only folders, pager order, active groups, collection isolation, new-page coverage, missing/overlapping groups, escaping paths, depth, symlinks and route collisions.

The unchanged current Lume.js v2.8.0 source corpus ([d1cb63c7](https://github.com/sathvikc/lume-js/tree/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd)) still checks/builds 406 pages with the original explicit manifests and search disabled. All 459 files per mount matched the previous installed package byte-for-byte. The sorted filename/SHA-256 manifest hashes are `89ca37aae254190f6b87aa291a01f40e2de106d5e8545f51ad17776fff043e4e` at root and `7ed8953e5305498ac5fb4809863f56960aed0d60b66fd63877d1cbcce793000b` at `/lume-js/`; the three existing historical unavailable-link notices remain. All 70 tests pass; the actual own site checks/builds 17 pages and 3 assets at both bases. No browser binary or assistive technology was available for this run, and no rendered-layout or conformance claim is made.

## 0.27.0: live source examples from VitePress

The MIT-licensed [VitePress checkout at 82705dd](https://github.com/vuejs/vitepress/tree/82705dd4c47e349ca05fab497283b5fa618f43b7) includes actual source imports in its [Markdown guide](https://github.com/vuejs/vitepress/blob/82705dd4c47e349ca05fab497283b5fa618f43b7/docs/en/guide/markdown.md) and [search configuration reference](https://github.com/vuejs/vitepress/blob/82705dd4c47e349ca05fab497283b5fa618f43b7/docs/en/reference/default-theme-search.md). The verifier pins the [license](https://github.com/vuejs/vitepress/blob/82705dd4c47e349ca05fab497283b5fa618f43b7/LICENSE), both docs and four source file blob IDs. It adapts six actual import paragraphs in selected excerpts to named empty fences: two whole-file snippet.js occurrences, the whole snippet-with-region.js and its named region, Algolia i18n TypeScript and crawler JavaScript. Literal input examples inside fences remain untouched. It retains source attribution and explicitly remaps one out-of-scope link. It omits unrelated sections and does not import VitePress line highlighting or arbitrary directives.

At both root and `/project/`, installed 0.27.0 with linked code produced all 10 files byte-identical to installed 0.26.0 with independent literal fences. Disabled 0.27.0 output also matched. An edit to the copied real region file, with source/config Markdown unchanged, changed only the guide HTML and updated both occurrences; other bytes, including search, were exact. The actual installed watched preview served the new content, kept it during source deletion, rebuilt after restoration, returned 200 HEAD for the guide and 404 for the source file URL. Replacing the previous version's literal fences manually then produced the same new output bytes. No source execution, network requests from the generated site, new dependency, or browser display claim.

Run `node examples/external-docs/verify-snippets.mjs /abs/old/src/cli.js /abs/new/src/cli.js` from the checkout. Set `LUME_VITEPRESS_ROOT` to use the pinned local checkout; otherwise fetch only those public pinned files. The own site also includes the sample config from its actual downloadable source file. Tests cover escape/literal parity, explicit scope, missing/duplicate/nested/invalid region markers, expansion bounds, symlinks, path and file restrictions, unknown or malformed references, collection isolation and installed watch recovery.

The unchanged Lume.js v2.8.0 release fixture ([d1cb63c7](https://github.com/sathvikc/lume-js/tree/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd)) still checks/builds 406 pages with snippets disabled. All 459 old/new files per mount matched: sorted filename/SHA-256 manifest `89ca37aae254190f6b87aa291a01f40e2de106d5e8545f51ad17776fff043e4e` at root and `7ed8953e5305498ac5fb4809863f56960aed0d60b66fd63877d1cbcce793000b` at `/lume-js/`. The three existing historical unavailable-link notices remain. All 75 source tests passed and the actual own site checked/built 17 pages, 3 assets at root and its project mount. Browser launcher existed but the Chromium executable was absent; the loopback HTTP and static tests do not establish browser layout, keyboard order or assistive-technology behavior.

## 0.27.1: versioned RTL navigation and reflow

The [reproducible fixture and real before/after screenshots](https://github.com/sathvikc/lume-docs/tree/evolution/lume-docs/examples/external-docs/rtl-versions) use a pinned section from [the Arabic Rust Book](https://github.com/Khaled-Ghallab/book-rust-ar/blob/f01222ab7c286f478053bd39b762f3c8603e85f3/src/ch01-02-hello-world.md) with two real console code blocks, a changed heading level only, attribution and exact chapter/license blob checks. The two version collections reuse that excerpt; remaining grouped navigation and the long-line stress page are synthetic (not real upstream release snapshots). An English pair serves as the independent LTR control.

| Real browser result, both mounts | 0.27.0 | 0.27.1 |
| --- | ---: | ---: |
| RTL open menu horizontal rectangle, 320px and 1280px | −109.77..50.23px | 16..176px |
| RTL document width at 320px | 430px | 320px |
| RTL document width at 1280px | 1390px | 1280px |
| RTL first-level nav padding start / end | 0 / 9.6px | 9.6 / 0px |
| LTR open menu at 320px | 144..304px | 144..304px |
| LTR open menu at 1280px | 1104..1264px | 1104..1264px |

Official Chrome for Testing headless shell 156.0.8078.4 (Playwright 1.64.1) ran 16 baseline/candidate, width, direction and mount combinations, each with JS-off native keyboard and JS-on search checks. At `/` and `/project/`, Tab/Enter activated the skip link then moved into the article, the native version disclosure opened with Enter/Space and Tab activated both missing-page fallback and equivalent-page links, and grouped navigation opened by keyboard. The long code's measured `scrollWidth` was 3714px inside a 288px mobile / 760px desktop scroller; the corrected document itself stayed within the viewport. The static no-script search list remained readable. JS-on search checked Arabic query direction, localized hit count, English fallback no-result language/direction, and keyboard clear/refocus in addition to LTR results. The browser role selector found the English fallback outline landmark. No physical device, WebKit, screen reader or full WCAG claim.

Both installed packages check and build 15 output files per direction and mount; exactly `_lume/site.css` changes, all generated HTML, script, manifest and other bytes remain identical. Seven GET bodies, seven HEAD status/MIME checks and a missing-route 404 verify each fixture/mount/package. All 459 historical corpus files (406 pages) and 27 original self-site files per mount differ only in the shared CSS. The 320×720 screenshots are genuine viewport captures before and after the same keyboard-open interaction and are stored outside the npm package. See the [browser setup, checksums, and screenshot hashes](https://github.com/sathvikc/lume-docs/tree/evolution/lume-docs/examples/external-docs/rtl-versions). The package adds no dependency or browser runtime.

## 0.27.2: mobile reflow with a custom theme

An installed-package browser audit of the own site and real English/Arabic Rust Book excerpts found a layout problem that automated WCAG-tagged axe checks did not detect. The site's custom `align-items: start` made long code, tables and an embedded demo widen the entire document. A separate bilingual fixture reproduced the failure with that same customization and a synthetic long-code/wide-table page.

| At root and project subpath, light/dark, widths 320/1280 | 0.27.1 | 0.27.2 |
| --- | ---: | ---: |
| Browser axe-core 4.14.1 scans | 104 | 104 |
| Reported WCAG A/AA-tagged violations | 0 | 0 |
| Whole-document horizontal overflow at 320px | 24 | 0 |
| Own affected page widths | 397–1020px | 320px |
| External stress page width | 3730px | 320px |

The patch kept 40 observed overflowing code/table scrollers keyboard-operable across 18 manual scenarios. The visible skip link moved focus into the article; the embedded counter operated by keyboard; English/Arabic search hit, empty and clear/refocus states worked. Selected computed text/background pairs measured at least 5.86:1. Axe marked color contrast incomplete in 24 baseline and 20 candidate scans; these remain incomplete, not passes or a comprehensive manual audit.

The 77 tests pass. Of the 459 historic Lume.js corpus files (406 pages) and 27 original own-site files per mount, only the shared CSS differs between installed packages. No browser or axe dependency ships. See [the reproducible browser fixture, pinned public sources and actual viewport captures](https://github.com/sathvikc/lume-docs/tree/evolution/lume-docs/examples/external-docs/a11y-browser). This is a narrow Chrome smoke against [reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow), not full WCAG conformance, physical-device, WebKit, or assistive-technology testing.

## 0.28.0: keep a translated topic when changing language

The installed 0.27.2 baseline with existing `theme.links` on English and Arabic reading pages sent readers to the respective language landing pages, not the corresponding topic. Its version menu also mixed locales when source filenames matched. The new explicit route groups pair distinct routes without assuming equal filenames or slugs.

The verifier uses the same checked [English Rust Book](https://github.com/rust-lang/book/blob/0dc9b6b273e51160f839868c1b8287a4e4221cec/src/ch01-02-hello-world.md) and [Arabic Rust Book](https://github.com/Khaled-Ghallab/book-rust-ar/blob/f01222ab7c286f478053bd39b762f3c8603e85f3/src/ch01-02-hello-world.md) project-directory excerpts as the prior browser study. It pins both chapter and MIT/Apache license Git blobs; each excerpt retains two original code blocks and attribution. The two synthetic releases reuse the same excerpts, not historical upstream snapshots. Different route slugs, entry pages and an unmatched English-only page are test inputs.

At root and `/project/`, baseline and candidate without `translations` built all 20 files byte-identically. Opting in changes only nine reading HTML files: four gain reciprocal language choices and the version menus no longer cross languages. CSS, search pages/scripts, manifests and other generated bytes remain exact. Five GET bodies, five HEAD status/MIME checks and one missing-page 404 passed per mount.

Real Chrome 156.0.8078.4 with Playwright 1.64.1 and JavaScript disabled completed 16 keyboard round trips (both version pairs, 320/1280px, light/dark, both mounts). The accessible English/Arabic navigation names, actual destinations, selected language, Arabic document direction, and lack of horizontal document overflow were checked. Unmapped routes do not acquire language choices. No cross-version equivalence inference, physical-device, WebKit or screen-reader claim.

Run `node examples/external-docs/verify-translations.mjs /abs/old/src/cli.js /abs/new/src/cli.js` with separately installed packages. Optional `LUME_TRANSLATIONS_SOURCE` points to local `en/` and `ar/` pinned chapter/license files; otherwise the verifier fetches only the pinned files. Set `LUME_PLAYWRIGHT` and `LUME_CHROMIUM` using the [verified browser setup](https://github.com/sathvikc/lume-docs/tree/4f3298e9fe507486d8da382b5fa39c81ab1e68fb/examples/external-docs/rtl-versions) to run the browser checks. No audit tooling ships in the package.

All 79 tests passed. The original 17-page own-site source is byte-identical across all 27 output files per mount without the option. The unchanged Lume.js v2.8.0 historical 406-page fixture remains byte-identical across all 459 files at root and `/lume-js/`; its three pre-existing historical unavailable-link notices remain. Sorted SHA-256 file manifests hash to `4d5f99bdb3feaa038a0ad85f47c7484660393bcb347280ba2f0054e953a1c4f9` and `3b9ffd9e8510412c2152be8e3f46fde90c7b9e94cafd9e57c3b88a3208ffc97b` respectively. Package inventory grows by only the translation route validator; no dependency change.

## 0.29.0: compact many-language navigation

[MDN localization](https://developer.mozilla.org/en-US/docs/MDN/Community/Translated_content) lists eight actively maintained translated locales. The verifier uses eight actual versions of the [HTML lang article](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/lang): English, Spanish, French, Japanese, Korean, Brazilian Portuguese, Russian and Simplified Chinese. It pins [mdn/content b7f0930](https://github.com/mdn/content/tree/b7f0930346223bb7a1b2e425e7dfdc8be3a4af5d), [mdn/translated-content a1937e8](https://github.com/mdn/translated-content/tree/a1937e85aabe8ded387f46bd8ba74285588eaa30), every exact article blob, and the [licensing page](https://github.com/mdn/content/blob/b7f0930346223bb7a1b2e425e7dfdc8be3a4af5d/files/en-us/mdn/writing_guidelines/attrib_copyright_license/index.md) blob `feb38e62632c417a1f1ac8df89e05cb9cc78437a`. Local fixtures contain only the title and first prose paragraph, attributed to Mozilla Contributors under CC BY-SA 2.5, with upstream links made absolute and glossary macros replaced with literal labels. No upstream text is committed or runtime-loaded. The header labels and synthetic theme links and previous snapshot exercise coexistence; they are not a reproduction of MDN's own theme or history. A separate six-long-label synthetic Arabic RTL fixture exercises wrapping and direction; it is not translated MDN material.

| Actual header height (CSS px) | 0.28.0 | 0.29.0 closed | 0.29.0 open |
| --- | ---: | ---: | ---: |
| MDN eight choices, 320px | 348.34 | 247.56 | 529.08 |
| MDN eight choices, 1280px | 117.78 | 67.39 | 340.91 |
| Synthetic RTL six choices, 320px | 609.08 | 316.34 | 608.25 |
| Synthetic RTL six choices, 1280px | 206.56 | 109.78 | 314.52 |

At 320px the eight-locale article title started at y548.52 before and y447.73 after; the RTL stress title moved from y809.25 to y516.52. In both mounts and themes the open list remains in flow and all destination links fit horizontally. The measurement is a 320 CSS pixel viewport, the common reflow reference width, not a physical device or an actual 400% browser zoom test.

Real Chrome 156.0.8078.4 / Playwright 1.64.1 with JavaScript disabled ran 32 compact scenarios (four/full groups, two fixtures, root/project, 320/1280, light/dark). Keyboard Tab to visible focus, Enter/Space toggling, Shift+Tab, last link activation, current locale, exact destination and unmapped pages passed. Escape did not close the native control. A focused second pass across all 16 largest-group scenarios removes the native `name` grouping as a test-only simulation: both menus remain in flow without intersecting or widening the document. This is not testing an old browser, WebKit or assistive technology.

At both bases, all 42 MDN fixture files and 35 RTL fixture files match byte-for-byte when the translation group is absent or has two or three choices. Larger groups change only the listed reading HTML files and conditional shared CSS. The unchanged Lume.js v2.8.0 406-page release corpus has all 459 files byte-identical at root and `/lume-js/`, including the three original unavailable historical-link notices. The previous own-site source remains byte-identical for all 27 files at root and its project mount; the updated own site checks and builds 17 pages and three assets at both mounts. All 80 tests pass. No browser tool or new dependency ships.

Reproduce from the checkout with `node examples/external-docs/verify-language-menu.mjs /abs/old/src/cli.js /abs/new/src/cli.js` and the separately installed packages. Set `LUME_PLAYWRIGHT` and `LUME_CHROMIUM` using the [verified browser setup](https://github.com/sathvikc/lume-docs/tree/4f3298e9fe507486d8da382b5fa39c81ab1e68fb/examples/external-docs/rtl-versions). Optionally set `LUME_MENU_SOURCE` to a folder containing the eight pinned lowercase locale Markdown filenames and `mdn-license.md`; otherwise fetch the exact public files. `LUME_MENU_FOCUSED=1` runs the largest groups only. The script prints measurements and exact changed files as JSON lines.

## Generate API references with TypeDoc

The optional [TypeDoc recipe](../reference/typedoc.md) uses the existing 0.29.0 renderer. The official [entry-point options](https://typedoc.org/options/input/) and [Markdown plugin options](https://www.typedoc-plugin-markdown.org/docs/options) support separate public declaration entry points and Markdown output. Install TypeDoc 0.28.20, typedoc-plugin-markdown 4.14.1 and TypeScript 5.9.3 in the consumer's build environment; none becomes a Lume Docs runtime dependency.

The verifier copies declarations from actual installed packages: Lume SSR 0.3.8, [967dc00](https://github.com/sathvikc/lume-ssr/tree/967dc00b0921cdb64264ab79636762c670ed16e7) (packed artifact SHA-512 `8484d30d3cb2eaef3d75bcd951f84288ee98c1b815806bc4b43711d1fbf7cbe0a171b14dbbbd3232f7565ca203bd3edb19d0f22243bc494c6cd2289fe6c5933a`), and independent MIT [mitt 3.0.1](https://github.com/developit/mitt/tree/b240473b5707857ba2c6a8e6d707c28d1e39da49) (npm integrity `sha512-vKivATfr97l2/QBCYAkXYDbrIWPM2IIKEl7YPhjCvKlG3kE2gm+uBo6nEXK3M5/Ffh/FLpKExzOQ3JJoJGFKBw==`). The verifier checks Git-style SHA-1 blob hashes computed from the installed declaration and license bytes. The SSR declarations match the pinned checkout; mitt’s generated `index.d.ts` is pinned by its npm artifact integrity and installed-byte hash, not claimed to be a raw source Git blob. Both license texts are copied into the temporary generated fixture; no upstream API text is committed. It uses TypeScript's own checker to compare each module's actual export names and function export signature counts with generated TypeDoc reflections.

| Installed declaration input | Markdown pages | Public export entries | Function export entries checked / call signatures | Re-exports |
| --- | ---: | ---: | ---: | ---: |
| Lume SSR, six public entry points | 52 | 48 | 36 / 61 | 15 |
| mitt, one entry point | 9 | 8 | 1 / 1 | 0 |

Counts are per entry point (function re-exports repeat). The SSR variable `jsxs` is separately checked as a callable `typeof jsx` alias with two signatures and a link to the actual generated `jsx` page; it is not counted in the function export metric. Callable type-only exports such as `Component`, `Handler` and `WildcardHandler` are also outside that metric. Mitt additionally preserves all six method overloads for `Emitter.emit`, `off` and `on`. All direct function overload headings are checked. TypeDoc emits 17 warnings on Lume SSR for referenced but non-exported helper types, including `ResolvedChild`, `JSXPropsArgs` and `DocumentOptions`; mitt emits none. No TypeScript diagnostics or TypeDoc errors. These warnings are not suppressed; the output is not a fully expanded type system.

The installed CLI checks/builds 62 reading pages with a hand-written guide, directory navigation, body search and two license assets. At root and `/project/`, all 71 generated files are deterministic across two builds; all 5,134 local anchor links and 836 fragments pass the independent generated-HTML graph check at each mount. Six GET bodies, six HEAD status/MIME checks and a 404 pass each mount. Reading pages have no script. The Markdown output matches a repeated TypeDoc generation byte-for-byte and needs no conversion. No actual browser, screen-reader or runtime API behavior claim.

The controlled update adds a declaration with a JSDoc `{@link Emitter.emit}` in a copy of mitt's installed types. TypeDoc generates one new Markdown page, including the relative `Emitter.md#emit` link; Lume Docs builds the actual fragment route and adds the new symbol to search. Restoring the original copy and regenerating reproduces every initial Markdown and HTML byte, removes the added page and search result, and the old route returns 404. The original installed dependency was not modified.

Reproduce from this checkout with a separately installed 0.29.0 CLI and an isolated tools project (replace the paths with the actual packed artifacts):

```sh
mkdir -p /tmp/lume-typedoc-tools
cd /tmp/lume-typedoc-tools
npm init -y
npm install --ignore-scripts --save-exact typedoc@0.28.20 typedoc-plugin-markdown@4.14.1 typescript@5.9.3 mitt@3.0.1 /absolute/lume-ssr-0.3.8.tgz
cd /absolute/lume-docs
node examples/external-docs/verify-typedoc.mjs /tmp/lume-typedoc-tools /absolute/consumer/node_modules/lume-docs/src/cli.js
```

Create the SSR tarball with the ordinary `npm pack --ignore-scripts` command on the pinned commit above. The verifier checks all declaration and license installed-byte hashes, the exact tool versions and mitt's registry integrity. It runs TypeDoc only against copies of the declared inputs, uses Lume Docs' real installed check/build/preview entry points, prints JSON evidence and removes its temporary output. The original runtime, version and dependency graph are unchanged.

## Versioned API references and symbol lookup

The installed Lume Docs 0.29.0 package (runtime unchanged from `1c86f3263b86204139ec24e745e100a943cf78c1`) consumes independently installed Lume SSR declaration packages: [0.3.8 at 967dc00](https://github.com/sathvikc/lume-ssr/tree/967dc00b0921cdb64264ab79636762c670ed16e7) (artifact SHA-512 `8484d30d3cb2eaef3d75bcd951f84288ee98c1b815806bc4b43711d1fbf7cbe0a171b14dbbbd3232f7565ca203bd3edb19d0f22243bc494c6cd2289fe6c5933a`) and [0.4.0 at bf1e64f](https://github.com/sathvikc/lume-ssr/tree/bf1e64f00e13f2e65fb63428e0314fc339d373b9) (artifact SHA-512 `4d38df21d386238813e2a63624f61ceecc53e60dd4ef7128d2f6eddbf6a0c0a81bcc02efbe26241a439e421cd90c1e46ecaedada1d8091600d916dca8e0f861d`). TypeDoc 0.28.20, Markdown plugin 4.14.1, TypeScript 5.9.3 copy only the six declared public entry points, required declaration helper and license from each installed package into a temporary project. The verifier checks exact installed-byte Git-style hashes. The new `index.d.ts` and `render.d.ts` hashes match pinned source blobs `326c67ad86e4bfe6bb5f56034b666794befa62ac` and `e8df0bd3ef737e6f821d4f64e2c10093ec8f5b9e`.

| Release | Generated API pages | Public export entries | Re-exports | Function export entries checked / call signatures | TypeDoc warnings |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0.3.8 | 52 | 48 | 15 | 36 / 61 | 17 |
| 0.4.0 | 57 | 56 | 18 | 36 / 61 | 14 |

TypeScript's checker verifies export names and function-signature counts per entry, including repeated re-exports; variables and type-only callable aliases are outside this metric. All direct overload headings are checked. 0.4.0 adds public `DocumentOptions`, `DocumentSlot`, `SyncDocumentSlot`, `StreamOptions` and `HtmlResponseOptions`; the three document types are also re-exported by `lume-ssr/render`. There are no removed public names in this pair; a removal scenario is not claimed. The SSR warnings for still-private helper types remain visible (the new public options remove four prior warnings and introduce one `OptionalProps` warning). No diagnostics from TypeScript or TypeDoc errors.

### Frozen search task results

The 22 [developer queries and expected destination routes](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/examples/external-docs/ssr-api-search-tasks.json) per release were fixed before testing (SHA-256 `e0afaa3057d6a395a82f370f9240a1f05bd36e4791a2699a179955cc63515a38`). Rank is the first result leading to one of the predeclared pages, with or without a section fragment. One task expects `HtmlResponseOptions` to be absent in 0.3.8; a correctly empty list scores one for that task. Missing expected destinations score zero. The reciprocal-rank score is the mean of those per-task scores, not a broad relevance benchmark.

The baseline and the alternative both use the existing body search client. Only the [upstream Markdown plugin title template](https://www.typedoc-plugin-markdown.org/docs/options/display#pagetitletemplates) changes: `pageTitleTemplates: { member: "{name}" }`. It changes only the first H1 in 42 old and 47 new Markdown files; every other line, filename, declaration signature, source link and code example remains unchanged.

| Release, 22 tasks | Baseline first / top 3 / found | Short title first / top 3 / found | Baseline → short-title reciprocal-rank score |
| --- | --- | --- | --- |
| 0.3.8 | 15 / 18 / 20 | 18 / 18 / 20 | 0.748 → 0.833 |
| 0.4.0 | 13 / 19 / 21 | 18 / 19 / 21 | 0.725 → 0.856 |

No predeclared task's rank worsened. For both releases, canonical `renderToString` moves 3→1, `serializeState` and `SafeString` 2→1, and `jsx` 35→4. New `DocumentSlot` and `SyncDocumentSlot` move 2→1, while generic `DocumentOptions` stays 2 and `Component` stays 12. Old `abort signal` and `progressive false` return no result; new `progressive false` returns three other matches but misses the predeclared `StreamOptions` page. These are real misses, not evidence that all other returned pages are useless. The result is specific to this fixture and task set.

At root and `/project/`, both title configurations generate 109 reading pages and 119 files with identical file inventories; repeated TypeDoc generation and repeated installed site builds are byte-deterministic per configuration. The independent HTML graph checks 8,387 local links and 1,411 fragments each. All 104 equivalent-page version links and five introduction fallbacks are checked against the actual route inventory per configuration/mount. Eleven GET bodies, eleven HEAD status/MIME checks and five missing-old-version symbol 404s pass per configuration and mount. Real Chrome 156.0.8078.4 / Playwright 1.64.1 runs every frozen query and verifies all returned links stay in the selected release, including the expected empty old new-symbol query. JS-off checks at 320 and 1280 CSS px activate the existing equivalent-page version link and labeled missing-symbol introduction fallback by keyboard, and the static search list stays version-local. No generated reading page has a script. No physical device, WebKit or AT claim.

All 89 retitled pages change their generated title fragments; for example, `#function-rendertostring` becomes `#rendertostring`. Do not silently alter prior published API bookmarks. The lower heading content and all generated route paths remain. The [versioned reference recipe](../reference/typedoc.md#keep-api-references-by-release) documents the option and limits; Lume Docs runtime and package version remain unchanged.

Reproduce with independently installed SSR 0.3.8 and 0.4.0 tarballs from the pinned commits, a separate tools project containing `typedoc@0.28.20`, `typedoc-plugin-markdown@4.14.1` and `typescript@5.9.3`, and the separately installed Lume Docs CLI. Use the [verified browser setup](https://github.com/sathvikc/lume-docs/tree/4f3298e9fe507486d8da382b5fa39c81ab1e68fb/examples/external-docs/rtl-versions) (no browser runtime dependency):

```sh
LUME_PLAYWRIGHT=/abs/tools/node_modules/playwright/index.mjs \
LUME_CHROMIUM=/abs/chrome-headless-shell-linux64/chrome-headless-shell \
node examples/external-docs/verify-versioned-typedoc.mjs \
  /abs/typedoc-tools /abs/old/node_modules/lume-ssr \
  /abs/new/node_modules/lume-ssr /abs/docs/node_modules/lume-docs/src/cli.js
```

The [task-by-task observed results](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/examples/external-docs/ssr-api-search-results.json) record both configurations; the two mounts yielded identical ranks, counts and first destinations. Rank zero means the predeclared target was not found (or the expected-empty task failed). The verifier prints full top-three results and checks the frozen task-file hash, public declarations, version route graph, deterministic rebuilds and browser behavior. This is optional build-tool advice, not a new search mode or a published release.

## 0.30.0: translated pages' production head metadata

The previous installed 0.29.0 package had absolute self-canonicals and a correct sitemap, plus 18 ordinary explicit language links, but no head alternate links. The [Google localized-page documentation](https://developers.google.com/search/docs/specialty/international/localized-versions) recommends absolute reciprocal links including the source page itself, and treats HTML and sitemap approaches as equivalent. We use just the HTML head; no changes to the existing [sitemap protocol](https://www.sitemaps.org/protocol.html) URL list or canonical generation.

The verifier uses exact pinned English, [French](https://github.com/jimskapt/rust-book-fr/blob/42bfcc8ccea02a1272e5fda936dd593b88361b80/FRENCH/src/ch01-02-hello-world.md), and [Arabic](https://github.com/Khaled-Ghallab/book-rust-ar/blob/f01222ab7c286f478053bd39b762f3c8603e85f3/src/ch01-02-hello-world.md) Rust Book project-directory excerpts, including two original code blocks per language. [English source](https://github.com/rust-lang/book/blob/0dc9b6b273e51160f839868c1b8287a4e4221cec/src/ch01-02-hello-world.md) and the translated chapter and dual MIT/Apache license blob hashes are checked. The French source's commented English originals are removed; visible prose and code blocks remain. Headings are promoted and attribution links added. The current/archived collections reuse these excerpts for two synthetic releases (not historic upstream snapshots). The different custom routes, landing pages and unpaired English page exercise genuine route mapping without guessed translations.

| Fixture configuration, both mounts | Candidate head alternate pages / links | Indexable absolute canonicals |
| --- | ---: | ---: |
| Production URL, no translations mapping | 0 / 0 | 7 |
| Translations, no production URL | 0 / 0 | 0 |
| Current three mapped, archives noindex | 3 / 9 | 7 |
| One current translation also noindex | 2 / 4 | 5 |
| Only one current translation indexable | 0 / 0 | 3 |
| Both release sets explicitly indexable | 6 / 18 | 13 |
| Current group, production URL, sitemap off | 3 / 9 | 7 |

The actual old and new installed CLIs build all 13 reading pages and 27–28 files per configuration at root and `/project/`. When no eligible group exists, all files are byte-identical. For changed files, removing only the new generated head links restores the exact old HTML bytes, including canonical, visible links, article, language, indexes and version controls. The unchanged sitemap XML is parsed and its URLs exactly equal indexable self-canonicals; no alternate extensions. An independent HTML parser checks head placement, unique IDs, reciprocal self-inclusive canonical targets, excluded pages, 153 local links and 13 fragments per mapped scenario (187 links without mapping). All 14 repeated builds are deterministic; 108 exact loopback GET bodies, 108 HEAD status/MIME checks and 14 missing-route 404s pass. Real production crawl, indexing, WebKit and AT behavior are not claimed.

Synthetic source tests also cover regional/script tags, valid extended/numeric locale forms that remain visible but do not emit head links, fewer than two eligible members, canonical duplicate locale and invalid URL/route rejection. Existing HTML language validation still applies. Actual support for individual language/region codes remains the author's responsibility.

Run `python3 examples/external-docs/verify-translated-head.py /abs/old/src/cli.js /abs/new/src/cli.js` with two separately installed packages. Optional `LUME_SEO_SOURCE` points to `en/`, `ar/`, and `fr/` subdirectories with the exact pinned chapter and license files; otherwise the verifier downloads only those public files. Python's standard HTML and XML parsers are development verification tools, not runtime dependencies.

The original 17-page own site matches all 27 files per mount without production metadata and all 28 files with its existing production URL/sitemap. The pinned Lume.js v2.8.0 historical 406-page fixture matches all 459 files at root and `/lume-js/`, including its three pre-existing unavailable-link notices (sorted file/SHA-256 manifests `4d5f99bdb3feaa038a0ad85f47c7484660393bcb347280ba2f0054e953a1c4f9` and `3b9ffd9e8510412c2152be8e3f46fde90c7b9e94cafd9e57c3b88a3208ffc97b`). All 82 tests pass. The updated own site checks/builds 17 pages and three assets at both mounts. No new dependency or client code.

## Static HTTP API reference from OpenAPI

**Decision:** use a separate maintained generator, not an OpenAPI parser or API console inside Lume Docs. The optional [consumer script and guide](../reference/openapi.md) use Scalar 1.9.0 (MIT, Node ≥22.19; npm integrity `sha512-M+uMLiHq5xrhYkiorhdGa4+JobQh0kffoDSbrd06Qbfasb0e0SVBWHRF/Uzr1G8k+S7ru/FwnRNYxODd7qqHwQ==`). It produces plain Markdown using a reusable renderer, independently of Lume Docs 0.30.0 and its supported Node versions. Compare the [OpenAPI 3.1 specification](https://spec.openapis.org/oas/v3.1.2.html), [Scalar generator's published API](https://www.npmjs.com/package/@scalar/openapi-to-markdown/v/1.9.0) and [GitHub's actual bundled description guidance](https://docs.github.com/en/rest/about-the-rest-api/about-the-openapi-description-for-the-rest-api). No new runtime setting or dependency was necessary.

**Source:** GitHub REST API description [revision 969698b2](https://github.com/github/rest-api-description/tree/969698b2f8d0d511d3ed208a3868d0772d4f5df6), `descriptions/api.github.com/api.github.com.json`, Git blob `b6236f4abf9c9a858789b355753aa42cb022bae9`, SHA-256 `4dce9e1717057156657c7206ad42bff60f6ca1e6982a4525d75ad5fcc2f1ceb3`. [MIT license](https://github.com/github/rest-api-description/blob/969698b2f8d0d511d3ed208a3868d0772d4f5df6/LICENSE.md), blob `b50625eb63949013cae604b1cadd42cfa1eaf825`, copyright GitHub 2020, included in the isolated fixture. The published source contains 858 paths and 11,147 internal references; the verifier checks the entire bundle's internal `$ref` targets but generates only five selected operations, including the original components unchanged. This is **not** proof of all paths, full OpenAPI semantics or a live API. No source or generated API content is distributed here.

| Selected operations | Why |
| --- | --- |
| GET repository languages | Small map-shaped response and authored JSON example. |
| GET repository issues | Required path and optional query parameters; array response and grouped error statuses. |
| POST issue | Required request body, required and optional fields, examples and multiple response media types. |
| GET issue | Multiple authored response examples and no-content status. |
| PATCH issue | Optional body, nested and composed types, error groups. |

The verifier independently reads the pinned JSON, checks operation title/method/path/ID, resolves local reference values for this sample, and compares output. All 5 operations, 25 parameters (12 required, 13 optional), 2 body requiredness flags, 22 top-level request fields, 24 declared response statuses, 24 status/media pairs, 21 direct response schema label occurrences and 8 authored JSON examples agree in their response-group or request-body sections. Repeated status schemas use Scalar's explicit “shown above” text. Nested schema fields, semantic constraints, every response header and generated/synthetic examples are not exhaustively graded. Model labels are not necessarily links; the actual checked page headings and `#schemas`/request-body fragments remain navigable. Scalar documents a recursion depth limit, marked-internal omissions and partial schema keyword coverage.

The installed Lume Docs 0.30.0 CLI builds 8 reading pages (5 operations, intro, authored guide, license), 15 total files per base including 2 hidden output files. Both `/` and `/project/` repeated builds are byte-identical. Across the real preview servers: 26 exact public GET bodies, 26 HEAD status/content-type pairs and 2 missing-route 404s. Chrome for Testing 156.0.8078.4 (sandbox enabled) with Playwright 1.64.1 at 320px reads every index page with JS off, verifies no scripts on API pages, checks 420 local references and 200 fragments and checks selected active elements/attributes (iframe, object, embed, form action, inline script, onclick, onerror) are absent. The authored request-body link is activated in both no-JS mounts. Static search list is usable with JS off; with JS on, the exact titles Create an issue, List repository languages and Update an issue rank first at both mounts, and an absent query returns no visible results. No visual layout, assistive tech or API behavior claim.

The verifier blocks global fetch during generation (zero observed attempts), checks seven unsafe/missing reference and external-data probes fail, rejects a colliding operation ID without changing output, refuses an unowned folder and leaves its authored file intact, and passes a local parsed object without approving Scalar file loading. A network-blocked trusted build is still recommended; this is not a sandbox against malicious dependencies or arbitrary descriptions. No source API endpoint was contacted. Removing PATCH from a copied description removes its generated Markdown, route, index and search entry; regeneration from the original restores exact bytes. The script and fixture deliberately exclude external or scoped schema references, referenced path items and webhooks. Source is already bundled by GitHub; multi-file bundling is not benchmarked.

Reproduce in an empty consumer project with the packed Lume Docs artifact, Scalar and Playwright:

```sh
npm init -y
npm install --ignore-scripts --save-exact /path/to/lume-docs-0.30.0.tgz @scalar/openapi-to-markdown@1.9.0 playwright@1.64.1
curl -fL https://raw.githubusercontent.com/github/rest-api-description/969698b2f8d0d511d3ed208a3868d0772d4f5df6/descriptions/api.github.com/api.github.com.json -o github.json
curl -fL https://raw.githubusercontent.com/github/rest-api-description/969698b2f8d0d511d3ed208a3868d0772d4f5df6/LICENSE.md -o github.LICENSE
cp /path/to/lume-docs/docs/reference/openapi-generate.mjs generate.mjs
cp /path/to/lume-docs/examples/external-docs/verify-openapi.mjs verify-openapi.mjs
CHROME_BIN=/absolute/path/to/chrome-headless-shell node verify-openapi.mjs
```

Use the [pinned browser setup](https://github.com/sathvikc/lume-docs/blob/0644f0f06a14645c5c3bb9fdd381ec32dd11bfa0/examples/external-docs/rtl-versions/README.md). The fixture commands create or edit the isolated consumer's `docs/` and config; do not run in an existing documentation project.

## 0.31.0: retain old and current heading bookmarks

**Problem:** the [versioned API reference](#versioned-api-references-and-symbol-lookup) improved symbol search using shorter TypeDoc titles, changing 89 existing heading IDs. [Docusaurus](https://docusaurus.io/docs/markdown-features/toc) supports explicit heading IDs, and [Starlight](https://starlight.astro.build/guides/authoring-content/) uses Astro's [custom heading ID plugin mechanism](https://docs.astro.build/en/guides/markdown-content/#heading-ids). Replacing an ID is useful if only the old bookmark matters. It does not keep both the old and new fragments. [MDN's fragment reference](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment) explains the native browser target.

In a frozen synthetic migration fixture modeled on the actual TypeDoc title change, an installed 0.30.0 first builds `legacy/render.md` with `# Function: renderToString()` and `## Progressive rendering`. Their emitted IDs are present at the old route. Move the file to `api/render.md` and change to `# renderToString` and `## Streaming options`: both prior IDs disappear. In either heading mode and base the old+new checked links fail; switching to existing `headingOverrides` in GitHub mode restores the old IDs but then the new link fails. Six baseline checks rejected. This is a realistic controlled migration, not a new TypeDoc corpus or proof of automatic mapping.

An explicit file/slug map, [`headingAliases`](../reference/navigation.md#preserve-old-and-current-heading-fragments-together), leaves the current heading IDs in place and adds inert empty spans as native fragment targets. No additional client script, CSS or dependency. Independent source files and versions own their own mappings. Targets are actual final headings, not another alias or raw HTML. The focused tests cover absent and malformed mappings, unsafe/reserved IDs, existing heading/footnote collisions, missing source and heading targets, chains/cycles, duplicate collisions, multiple aliases, Unicode, existing override coexistence, explicit redirects and version-isolated links. Failed builds preserve prior output.

**Installed and browser proof:** use two separately installed package artifacts, 0.30.0 and 0.31.0. At both `/` and `/project/`, with safe and GitHub heading modes, all 36 fixture output file comparisons are byte-exact when aliases are absent. With aliases added and the source otherwise identical, only the target reading page changes (four cases); removing only the new spans recovers exact previous HTML including code/prose, and search/manifest bytes are identical. After adding both old/current source links and route aliases, all 40 public GET responses match generated files byte-for-byte and HEAD status/MIME matches.

Chrome for Testing 156.0.8078.4 with Playwright 1.64.1, sandbox enabled: 16 contexts crossing both modes, both mounts, 320/1280px and JS enabled/disabled. Direct old/new H2 fragment positions differ by 2px at most; the prior/current H1 anchor positions are identical (the existing zero-height title anchor remains in use). Each H2 has one role/name, each page has one visible title with the new name, and Tab after either old/current H2 fragment reaches the same next link. IDs are unique, alias spans are hidden from accessibility naming, page scripts are absent, and the guide's old-link activation lands on the expected native target. No screen-reader, WebKit, visual-theme or accessibility-certification claim.

| Moved route scenario | Observed old-fragment behavior |
| --- | --- |
| Explicit fixed alias fragment in redirect target | 16/16 reach the configured section, including JS off |
| Route-only redirect with an incoming old fragment, JS on | 8/8 preserve the incoming fragment |
| Route-only redirect with an incoming old fragment, JS off | 0/8 preserve the incoming fragment; the destination page still opens |

This confirms the existing redirect limitation. The alias feature does not change redirect behavior.

**Historical control:** regenerated the pinned Lume.js 2.8 release via the [ten-version import](../../examples/lume-js-docs/README.md), and built the same unchanged sources through both installed packages. All 459 files per mount (406 reading pages) are byte-exact at `/` and `/lume-js/`. The prior three unavailable v1.0.0 links remain unchanged. The original Lume Docs own source also produces identical 27 files per root/subpath before its new guide text. No-opt-in behavior is unchanged.

Reproduce in two disposable projects using the packed old 0.30.0 and new 0.31.0 artifacts; install Playwright 1.64.1 in the new project and use the [pinned Chrome setup](https://github.com/sathvikc/lume-docs/blob/0644f0f06a14645c5c3bb9fdd381ec32dd11bfa0/examples/external-docs/rtl-versions/README.md). From the repository, run:

```sh
node examples/external-docs/verify-heading-aliases.mjs /path/to/old-consumer /path/to/new-consumer /path/to/chrome-headless-shell
```

The verifier writes into those disposable project directories. It neither needs nor modifies the actual API source or published deployments.

## 0.31.1: actionable link diagnostics

**Maintainer workflow:** [Docusaurus edit URLs](https://docusaurus.io/docs/api/plugins/@docusaurus/plugin-content-docs), [Starlight edit links](https://starlight.astro.build/reference/configuration/#editlink) and [VitePress edit links](https://vitepress.dev/reference/default-theme-edit-link) allow a contribution URL. Lume Docs already supports the equivalent with collection-specific [page links](../reference/theme.md#add-an-edit-or-feedback-link-to-each-page), including disabling them for an archived collection. The separately configured pinned GitHub source link is provenance, not a mutable edit action. No duplicate configuration or guessed Git last-updated date was introduced.

The actual gap was troubleshooting a generated broken heading fragment. The installed 0.31.0 CLI reported only source file and URL. Read-only `inspect` provides inventory hints but deliberately does not check generated fragments. The 0.31.1 diagnostic adds the original Markdown usage line/column and a reason. It keeps collection identity, handles frontmatter offsets, and names generated landing metadata fields when a parser source position does not exist. It still stops at the first invalid link.

**Real copied sources:** the verifier adapts deliberately invalid fragments only in disposable copies, restores the original bytes, and verifies both installed versions reject `check` and `build` with status 1 without replacing the prior valid output. No actual documentation repository is modified.

| Source | Actual usage location | Prior error location |
| --- | --- | --- |
| Lume.js 2.8.0, `docs/api/addons/repeat.md` | 43:175 | collection + file |
| Lume.js 2.6.2, same path | 41:175 | collection + file |
| Lume-SSR 0.1.1, `docs/api-reference.md` | 403:32 | file |
| Rust Book Hello, World, reference usage | 88:1 (definition at line 212) | file |

Lume.js uses the [pinned release import](../../examples/lume-js-docs/README.md), 2.8 release `d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd` and its ten release versions. Lume SSR uses the [six-page import](../../examples/lume-ssr-docs/README.md), `db2be5d732a924c6349e543c14c42c86828df419`. The independent Rust Book source is [revision 0dc9b6b](https://github.com/rust-lang/book/tree/0dc9b6b273e51160f839868c1b8287a4e4221cec), with `src/ch01-02-hello-world.md` blob `a70b2db6d39201822c1e77379dca127d19e446d2` and `src/ch01-01-installation.md` blob `a9e03f534aec9791f6b8200068376fa5678a576c`. [MIT](https://github.com/rust-lang/book/blob/0dc9b6b273e51160f839868c1b8287a4e4221cec/LICENSE-MIT) and [Apache](https://github.com/rust-lang/book/blob/0dc9b6b273e51160f839868c1b8287a4e4221cec/LICENSE-APACHE) license files are included in the isolated fixture, not distributed here. The Hello, World chapter is copied to `index.md`; its three reference destinations are adapted from mdBook HTML to the actual local installation Markdown or exact pinned source URLs for the other two chapters. Its line positions remain unchanged. The fault is injected only in the troubleshooting definition on line 212; the error correctly points to line 88's reference usage. This is a controlled two-chapter adoption, not a complete mdBook conversion.

At root and subpath, 10 faults across the chosen sources (including both Rust Book heading modes) produce 20 matching old/new command failure checks. All valid builds remain byte-identical between independently packed and installed versions: 459 files per mount over 406 Lume.js reading pages, 11 files per mount for SSR, 9 files per Rust Book mode/mount, and 27 files per original own-source mount (1,030 file comparisons). The prior pinned unavailable links remain unchanged. Actual watched preview at `/book/` reports the Rust reference usage at 88:1, serves the exact prior response body during the failure, and restores the same body after the copied source is corrected. Focused tests also cover LF/CRLF and BOM with YAML, inline/reference links, callout/disclosure/list usage, images, missing aliases, generated metadata fields, invalid encodings, unsafe removed attributes, redacted query/user info and escaped control characters in labels and destinations. Existing acceptance and rejection rules remain unchanged; this is not general secret scanning. For unchanged sources, no generated output, client script, CSS or dependency changes. This diagnostic-only patch has no new browser or accessibility-performance claim.

To reproduce, use the two pinned installed CLI paths and the imported fixtures above. Download the four exact Rust Book source/license files into a new fixture directory (without a `docs/` subdirectory). The source-only verifier builds its local two-page site and edits only the copied docs to inject and restore the faults. Pass an unchanged checkout of the prior own-site content for byte parity:

```sh
node examples/external-docs/verify-link-diagnostics.mjs \
  /path/to/old/node_modules/lume-docs/src/cli.js \
  /path/to/new/node_modules/lume-docs/src/cli.js \
  /path/to/lume-js-import /path/to/ssr-import /path/to/rust-fixture \
  /path/to/prior-lume-docs-checkout
```

## Compose shared Markdown parts

**Why:** [Docusaurus Markdown partial imports](https://docusaurus.io/docs/markdown-features/react), [VitePress Markdown includes](https://vitepress.dev/guide/markdown#markdown-file-inclusion), [mdBook include helpers](https://rust-lang.github.io/mdBook/format/mdbook.html) and [Docutils inclusion](https://docutils.sourceforge.io/docs/ref/rst/directives.html#include) are common approaches, with different relative-path, template and rendering semantics. Lume's linked code snippets are not prose includes. The installed 0.31.1 CLI prints Iconify's real inline include marker as literal code, with the referenced prose absent. Rather than introduce a partially compatible core extension, the [optional JSON composition recipe](../reference/markdown-parts.md) makes the selected parts and destination pages explicit.

**Actual licensed adopter:** Iconify website [revision e46610b](https://github.com/iconify/website/tree/e46610bf29efb731fa28e6fc8da7fff8c9ea88d4) and [earlier revision d6a626d](https://github.com/iconify/website/tree/d6a626d9e51f0701cc1902a8a3f52e7b5d7048f6), both exact source snapshots, not asserted product releases. [Repository licence](https://github.com/iconify/website/blob/e46610bf29efb731fa28e6fc8da7fff8c9ea88d4/license.txt) Apache 2.0, blob `b79df94b21172b89f33b07e7f186f9893adb6ccc`, copyright 2020–present Vjacheslav Trushkin. The selected blobs are identical in the two revisions; the verifier confirms every pin in both. Included license and exact pinned source links appear in the generated fixture, not in this repository.

| Actual source | Git blob |
| --- | --- |
| `docs/iconify-icon/add-api-provider.md` | `87ca6e993b0161d7ec97c7fa631a599f25afda77` |
| `docs/icon-components/react/add-api-provider.md` | `f8a4b03d03d2cc94d5796b68a745bdb9c50ba50e` |
| `partials/icon-components/functions/add-api-provider/intro.md` | `c5ced835e1ee8565c9121b5fa68c1e7c2bdecec5` |
| Same folder, `props.md` | `3757f80f15d9a418b14f7966a9b3b9582b48cb01` |
| Same folder, `footer.md` | `de3d5d2eafe2a521d5e2214ba804ca3247491ed0` |
| `docs/api/providers.md` | `d6220b9399fc4ce04c6bf898fddbe75cc70a285f` |

The two component pages genuinely reference the same introduction, parameter description and footer. The footer appears in seven product documentation pages in the pinned tree. Use the actual chosen H1 and Usage heading, three shared Markdown parts (adapt Iconify's custom inline code prefixes to normal code), and the actual provider-page heading/first paragraph as the local destination. Exclude the unrelated animation component, YAML dialect and code-example directives. The shared links already use source-root `/docs/api/providers.md`; no implicit rebasing. Explicit attribution links point to actual sources and part paths at each snapshot. This is a controlled reference excerpt, **not** full Iconify rendering compatibility.

The recipe emits five reading pages for each source snapshot (two product excerpts, destination, introduction and licence). Installed Lume Docs 0.31.1 checks/builds ten pages at `/` and `/project/`, with 18 generated files at each mount. Recomposition is byte-deterministic, and repeated site builds are identical. Each of the four actual product pages has its current Usage heading and two checked article links to its own collection's provider page, not the other collection. Source map entries match the actual local part hashes and line slices; the map is hidden from published output. Search scopes stay separate. No scripts in the four reading pages; no browser/assistive-technology claim. The real preview serves 32 public GET bodies byte-exact and equivalent HEAD status/MIME; four negative requests for part paths/source map return 404.

An injected broken footer link in only the current source copy produces an actual installed CLI error at the React page's generated **14:5** at both bases. The deterministic line map resolves it to `parts-current/shared/footer.md:1:5`, not a fake upstream source position. The failed build leaves prior site bytes unchanged. Restore and recompose for exact output recovery. A separate controlled change to the current shared footer updates both product copies while the earlier generated source tree and rendered pages remain byte-identical; temporary page addition/removal removes the stale output route. The public JSON recipe command also regenerates the exact same files and map.

Fifty-three denial probes cover unsafe paths, symlinks, unresolved include markers, invalid UTF-8/frontmatter, page and case-folded directory collisions, and unrelated output. The version-2 ownership map checks every generated page hash, exact inventory and well-formed contiguous source ranges before replacement. Obsolete or malformed maps, missing/extra entries and edited generated pages are refused; the complete existing fixture subtree stays unchanged in the ownership probes. This detects accidental changes, not intentional map forgery, and assumes no concurrent writers. Case collisions are tested on Linux, not a physical case-insensitive filesystem. This is an optional trusted build script, not a templating language, general source mapper, remote include engine or hostile filesystem sandbox. No new core behavior, version or dependency. The final packed 0.31.1 artifact was installed separately, its packaged recipe command ran, and all 18 subpath output files match the pre-recipe installed package byte-for-byte. The core sources and dependency lockfile are unchanged; no historical corpus rerun was claimed for this docs-only recipe. All 89 generator tests and own-site check/build at both bases pass.

Reproduce using a local Iconify checkout containing both pinned commits and an empty consumer with the installed Lume Docs 0.31.1 artifact. From the Lume Docs repository:

```sh
node examples/external-docs/verify-markdown-parts.mjs \
  /path/to/iconify-website /path/to/disposable-consumer
```

The verifier creates and modifies only disposable copied Markdown and generated source/output. It does not need the upstream generator, execute its code, or fetch linked destinations.

## 0.33.1 — Release promotion without losing old preview addresses

The existing pinned historical fixture (403 documentation pages, ten
versions, 406 generated pages including catalogue and changelog, 46 legacy
directory redirects) and the separate actual v2.8.0 fixture are unchanged.
An installed 0.33.1 package reproduced both from their actual upstream
Markdown and original site route indexes. Review the release-promotion
example for the exact pins and reproduction commands.

| Check per deployment base | Result |
| --- | --- |
| Old / new generated pages | 406 / 406 |
| Old preview routes missing before promotion redirects | 47 |
| Explicit reviewed redirect pages added | 47 |
| Previously existing docs routes retained | 356 |
| Actual old documentation article IDs found on current destinations | 3,559 |
| Existing directory redirects retained | 46 |
| Other existing output files changed by opt-in | only index.html, 404.html, redirects.json |
| Source documents changed by opt-in | 0 |

Both root and `/lume-js/` builds passed. The root fallback and 404 contain
the opt-in legacy SPA resolver, so they necessarily change when explicit
redirect mappings are added. The static verifier also tests negative
controls using a real old preview page: absent target file, ambiguous
target file and occupied source route. These are rejected before mapping.
The old stable source snapshot is byte-identical in its new archive.
The article-ID audit is limited to documentation pages, not changelog
anchors, asset URLs, arbitrary hash/query syntax or text semantics.

The actual Lume SSR 0.6.0 site at 4a1ba45bad48ca07f1ddae4762004778d3ffd828
also passed inspect/check/build with the installed generator at root and
`/lume-ssr/`: 15 pages, 9 assets, 17 HTML files, 738 local links/assets,
324 fragments, 29 GET/HEAD byte checks and 404 behavior per base.
All 91 existing Lume Docs tests passed. The Lume Docs site guides built
at root and `/lume-docs/` (17 pages, 3 assets).

The existing release verifier independently checked 4,030 actual rendered
version-choice links, 3,561 upstream heading IDs, 3,996 distinct local URLs,
2,630 code blocks and all 46 legacy redirects at each deployment base.
Chromium (headless shell 156.0.8078.4) navigated one real old bookmarked
fragment for every restored route: 47/47 per base, 94/94 total, without
external requests or page errors. With JS disabled, the one representative
direct redirect per base reached the destination page but lost its incoming
fragment. Preserve the original page instead when that limitation matters.
No physical-browser, host/CDN routing, exhaustive fragment-navigation or
semantic equivalence claim is made.

## 0.34.0 — real watched authoring with no static output change

The installed 0.33.1/0.34.0 comparison used the real Lume SSR 0.6.0 docs
site pinned at 4a1ba45bad48ca07f1ddae4762004778d3ffd828. Both bases preserved
all 31 baseline output-file hashes. Foreground browser edits were visible
in 2.066 s at root and 1.378 s at the project subpath in the recorded
run; repairs after intentionally broken links were visible in 0.917 s and
1.344 s. Two simultaneous reading tabs, repeated saves and existing
bookmarked query/fragment navigation passed. A failed build produced no
reloads and no output changes; search and JavaScript-disabled readers
remained manual. The baseline did not update automatically. No external
requests or page errors were observed.

The separate versioned controls check successful addition, deletion and
the archived version selector's introduction fallback. A deleted open
page reaches the strict generated 404; manual reload is needed after
restoration. The complete historical 406-page Lume.js build also retained
all 459 output-file hashes at each base with the installed candidate.
All 93 core tests passed. The [reproducible browser experiment](../../benchmark/watch-refresh/README.md)
records actual local observations, not build-time or background-tab
performance guarantees. This feature adds no production assets.

### 0.34.0 race correction before publication

Independent review found an actual two-rename commit-window false 404.
The timing-only installed browser probe reproduced it in both a watched
and a separately invoked build at root. The correction passed all four
root/subpath × writer cases: the browser requested during the real
1.8-second gap and subsequently displayed the latest page with its
refresh helper intact, in 1.850–1.891 seconds from release of the held
HEAD. Failed builds still produced zero reloads, genuine deletion remained
a strict 404, and no external requests occurred. A separate CLI build
also advances the revision while watch is paused for a config change.
A real rename rollback keeps the previous generation; prolonged
unavailability returns a bounded script-free 503. All 96 core tests
passed. The ordinary real SSR site and versioned browser controls passed
again with byte-identical production files at both bases. The 406-page
historical Lume.js fixture retained all 459 output hashes per base against
the intermediate 0.34.0 package. The development version remains 0.34.0; no publication or dependency change.

## 0.35.0 — optional static syntax colors

The installed package with the optional Shiki 4.8.2 token recipe colored
49/49 actual code blocks on the pinned Lume SSR 0.6.0 documentation site
(4a1ba45), with all block text unchanged. At both root and /lume-ssr/,
15 pages passed 320px no-JavaScript reading, keyboard pre focus and
computed light/dark contrast (minimum 7.05:1 in the fixed dark panel).
The default 31 output files remained byte-identical to 0.34.0. The
actual 403-source /406-rendered-page Lume.js v2.8 fixture retained all
459 file hashes at both bases with highlighting disabled. No new runtime
dependency or browser script is required. Both actual browser copy-button
activations delivered exact code to the controlled clipboard mock. All 99
core tests and strict TypeScript 5.9.3 consumer type checks passed. See [the reproducible probe](../../benchmark/highlight/README.md).

### 0.35.0 Unicode correction before publication

A split supplementary scalar formerly passed text reconstruction by
UTF-16 code units but produced replacement characters in separate spans.
The corrected package rejects that boundary with a file/language-specific
error. Installed Chromium at both root and /pkg/ preserved exact mixed
Unicode text and controlled copy payloads, rejected the deliberate split
in check/build/watch, retained last-good output and browser navigation,
and recovered after correction. All 100 core tests passed.

### 0.35.0 — HTTP bookmarks after a real release promotion

The optional installed exporter consumed the pinned Lume.js release-promotion output and emitted 93 exact rules per provider at both root and /lume-js/. With a loopback HTTP server issuing real 302 responses, JavaScript-disabled Chrome for Testing 156.0.8078.4 navigated all 47 retired preview routes and 46 original directory aliases on each base (186 real navigations). Six separately generated alias/fixed Unicode controls also passed. The server intentionally forwarded queries; all 192 raw Location checks and final selected bookmarks were exact. Representative static HTML controls reached the destination but carried neither incoming query nor fragment. All 358 old moved-page article IDs were present on the destination pages at each base; this does not assert semantic equivalence or test every ID in the browser.

The baseline and candidate installed builds preserved 459/459 default files and 506/506 promoted output files per base. Exporting rules changed no generated byte. The input content was unchanged. 102 tests passed; both self-site bases passed check/build. No CDN deployment, provider parser, production redirect behavior, new runtime dependency or generator setting was tested or introduced. See [reproduction and measured scope](../../benchmark/http-redirects/README.md).

## 0.35.1 — visible focus after opening version picker

Actual installed Chromium on the pinned ten-version Lume.js documentation showed a persistent open menu covering the center of focused navigation summaries: 96/256 tested later focus positions at 320 CSS px, zero after moving the disclosure into normal flow. Neither version covered those controls at 1280 CSS px. Across both bases, current/historical pages, light/dark and JavaScript on/off, 32 walks per version each traversed ten version links and sixteen following focus positions, then reversed to close the native disclosure. All 456 generated files per base were byte-identical except the default CSS. The separate pinned English/Arabic Rust Book version fixture found four additional partially covered controls before and zero after; all four 15-file outputs changed only the same CSS. Search clear/refocus and native link selection remained usable. See [browser evidence and screenshots](../../benchmark/version-focus/README.md).

A repeat of the full 104-scan own-site and pinned Rust Book accessibility audit found zero automated violations and zero document overflow for both versions. The 20 color-contrast incomplete scans remain incomplete in axe 4.14.1. An independent computed solid-color check on the candidate measured 184 text-bearing samples within all 152 incomplete table-cell target occurrences; minimum 12.23:1, no unresolved color pairs in those sampled targets. The existing selected contrast checks were at least 5.86:1. This is a measured check of those actual text/background pairs, not a remapping of axe findings or a screen-reader, physical zoom or conformance certification. All 102 tests and both self-site mount checks passed.

## 0.35.2 — faster checked watch rebuilds on real versioned docs

The pinned 403-source, ten-version Lume.js site with body search and a configured stylesheet was tested through separately installed CLI packages. Four successive real prose changes per base measured median save-to-rebuild 3.124→1.781 seconds at root (43% lower), 3.214→1.342 seconds at the subpath (58% lower). The last valid output survived both a broken Markdown link and a changed real target heading still referenced by an unchanged FAQ page. Repairs, stylesheet replacement, search update, archived isolation and config pause passed. All 468 generated file hashes per base matched the baseline at the same six successful content/theme states. Memory samples were mixed (up to 8% higher maximum sampled RSS at the subpath); no universal speedup or memory improvement claim.

Actual foreground Chromium reading updated in 1.872/2.921 seconds at root/subpath and repaired in 1.338/1.896 seconds. Query and fragment survived, archived content stayed unchanged, no failed-build reloads, external requests or page errors occurred. Search and JS-disabled reading remained manual. The [paired benchmark and raw receipts](../../benchmark/watch-scale/README.md) describe the exact measured scope and bounded watch-only cache; no new setting, runtime dependency or deployed output.

The original importer configuration (without benchmark search/theme opt-ins) passed standalone installed check/build at both bases with all 456 generated files byte-identical.

## 0.36.0 — preserve meaningful inline text semantics

Four pinned licensed Markdown sources (GitHub Docs, Markdown All in One, primecount and Thermopack) had 45 actual native keyboard/subscript/superscript tags in selected ordinary Markdown excerpts. The installed 0.35.2 baseline and 0.36.0 default emitted zero; primecount's exponent became ordinary adjacent digits. The opt-in restored all 45 per base. Actual JavaScript-disabled Chrome 156.0.8078.4 matched the isolated native GFM reference's DOM text, no attributes, vertical alignment and accessibility-node role/ignored status. The 37 keyboard elements per base used the native monospace font; four subscript and four superscript roles matched. The keyboard node itself is ignored by Chromium's accessibility tree, so no dedicated announcement or screen-reader behavior is claimed. A separate JavaScript-enabled unsafe-control page emitted no active HTML or external requests.

All 13 default output files matched per base; opt-in changed only five intended HTML files, with search, manifest and assets unchanged. The frozen historical 403-page Lume.js default build retained all 456 output-file hashes at each base. Installed TypeScript 5.4.5 and 5.9.3 strict JS/TS, NodeNext/Bundler and completion checks passed, as did 109 tests and both own-site mounts. See [measured source and browser scope](../../benchmark/inline-semantics/README.md). No raw HTML parser or new sanitizer rules, client code, runtime dependency or generalized dialect support.

## 0.37.0 — explicit version topic correspondence

Real MIT-licensed Lume.js source renames between pinned v2.2.1 and v2.3.1 moved isReactive and withPlugins documentation from core to addons paths. The installed default version picker sent all eight tested keyboard switches (four directions at each of two bases, JavaScript disabled in Chrome 156.0.8078.4) to introductions despite actual same-topic pages. The explicit groups restored all eight; the genuine missing v1.0.0 withPlugins topic retained the introduction. All 380 actual version choices on 19 mapped pages at each base met the explicit group/self/missing contract. Historical noindex remained intact, with no external requests in those navigation checks.

All 456 default generated files at root and /lume-js/ matched baseline bytes. With opt-in, exactly 19 HTML files per base changed, and only in their version-picker markup; original source, routes, redirects, other content and assets remained unchanged. The separate installed English/RTL Arabic synthetic browser control verified language choices, renamed links, absence fallback, reused-filename conflict, noindex and non-versioned exclusion at two bases. Strict installed TypeScript 5.4.5/5.9.3 JS/TS NodeNext/Bundler/completion checks passed; 111 tests and both own-site mounts passed. See [pinned source and browser proof](../../benchmark/version-topics/README.md). No title/semantic inference, runtime dependency, new client JavaScript or deployment.

## 0.38.0 — repair independent URL diagnostics together

The actual pinned 403-page, ten-version MIT-licensed Lume.js corpus at root and /lume-js/ was copied for eight controlled independent defects across four collections: generated frontmatter action, missing page, fragment, image, remote image, query, reference-style link and sanitizer-removed scheme. These were injected test defects, not upstream findings. Ordinary installed 0.37.0 required eight failed checks with individual fixes plus final success at each base; opt-in 0.38.0 reported the exact same eight messages in order in one failed check, then one successful repair check (nine→two invocations).

All diagnostics retained existing version labels, source-relative usage positions or field names, and redaction. The three genuinely declared unavailable historical links remained separate successful-check warnings. Source copies were restored and last-good files matched throughout failed checks/build. Malformed frontmatter and an unsafe symlink to a controlled sentinel stopped before any grouped reporting. Synthetic 100/103-error controls verified the exact cap and additional-error marker. Ordinary installed check/build on the unmodified historical corpus retained all 456 generated file hashes at both bases; opt-in clean check also passed. Strict installed TS 5.4.5/5.9.3 JS/TS NodeNext/Bundler and completion checks, all 115 tests and both self-site mounts passed. See [reproduction and observed invocation counts](../../benchmark/all-links/README.md). No generalized validation aggregation, network checks, output writes, or timing claims.

## 0.38.0 — existing SVG migration

Five real pinned diagrams referenced by the dual-licensed Rust Book and rustc developer guide include raw HTML images, a Markdown image and a link to a detailed figure. All original local SVG files are refused by the installed CLI; removing them leaves the three raw references stripped and the two Markdown destinations invalid. A reviewed resvg 0.51.0 author-side export, with explicit Liberation fonts, restores four inline images with original alt text and five full-size PNG links. A fontless/default trial lost labels despite a successful export. Five 1600px derivatives total 423,450 bytes versus 50,829 original bytes. No general rendering-fidelity claim.

Actual Chrome 156.0.8078.4 at both / and /manual/, 320/1280 CSS pixels and JS on/off checked 40 page reads, 32 inline images, 40 keyboard full-size links and 48 direct SVG 404s. No active SVG from the synthetic control, no outside requests, no page errors; 16 repeated output hashes per base matched. See [source pins, replay and limitations](../../benchmark/svg-migration/README.md). The author-only workflow leaves the generator, image policy and package version unchanged.

## 0.38.1 — return to a used search

The 403-page ten-version real Lume.js corpus and pinned licensed Japanese/Arabic Rust Book Cargo chapters produced 32 actual browser scenarios at both mounts, including all search modes, localized word fallback, RTL, literal markup and punctuation, keyboard and pointer activation. Installed 0.38.0 retained none of the 128 tested return/reload points; installed 0.38.1 retained every exact query and filtered order/status, with 28 keyboard-first cases returning to the selected result on both Back events. No extra history entry, query-bearing generated URL/referrer/request, active markup or outside request. Clear/edit and new collection checks remained empty of saved query state. Actual Chromium did not expose any persisted BFCache restoration, even in the cacheable static condition; that branch has model coverage only.

All 456 historical no-search files match per base; search-enabled 466/469 and localized 11/14 match, with only existing selected search scripts different. All 118 tests and own-site check/build at both mounts passed. See [replay and precise limitations](../../benchmark/search-history/README.md). No script on reading pages, versioned-route changes, new runtime dependencies or mandatory configuration.

## 0.38.1 — a real AsciiDoc migration without executing Antora

Three pinned Apache Camel sources (Architecture, Bean Injection and Bean Integration, Apache 2.0) establish a real Asciidoctor.js 4.4.0 SECURE and Pandoc 3.1.11.1 preconversion. Installed Lume refuses original .adoc; naive GFM fails 40 URL checks per base. Explicit conversion preserves all 15 source code blocks/languages, eight native section IDs, 18 table cells and three labeled admonitions, three local cross-links, exact licensed PNG and license/NOTICE. The one reviewed tabs block becomes three sequential labeled examples. Another tabs page and actual include-dependent File Component are refused; its generated options are not silently omitted. The synthetic secure-mode test emitted neither sentinel’s contents and made zero loopback requests, but retained include references and passthrough script in intermediate HTML. Filesystem reads were not traced.

Actual sandboxed Chromium at / and /manual/, 320/1280 CSS px JS-off/on, passes 24 page reads, 64 bookmarks, 24 keyboard cross-links, eight image loads and full-size links, and 24 asset GET/HEAD pairs. Eleven generated file hashes repeat per mount. No active raw HTML, outside browser request, native source parser, new dependency, version change or general safe-upload/Antora parity claim. See [source pins and replay](../../benchmark/asciidoc-migration/README.md).

## 0.38.1 — Unicode source filename migration

A pinned, Apache-2.0 self-llm tree contains 232 non-ASCII Markdown paths out of 308. Installed Lume Docs refuses the original path layout and literal/encoded Unicode routes. Reviewed ASCII source copies of the catalogue and four real tutorial excerpts preserve four code blocks, eleven secondary heading IDs, and two original PNGs with three references. Three stale links were verified against the upstream tree and corrected separately; the full repository was not imported.

Actual Chromium at / and /manual/, 320/1280 CSS px and JS on/off passed 40 page reads, 64 old-path fragment navigations, 48 keyboard crosslinks and 24 visible search links, with no outside requests. A loopback exact HTTP mapping admitted 24 positive requests and refused 27 negative requests. This proves only the local host behavior; the example old same-origin paths are hypothetical, not prior deployed URLs. Existing provider export stays ASCII-only. See [source pins and replay](../../benchmark/unicode-path-migration/README.md). No core grammar, runtime, version or dependency change.

## 0.38.2 — update the build-time renderer to Lume SSR 0.7.2

The four vendored modules and MIT license are copied exactly from the approved upstream packed source at 22de1ab. The generator now lets the renderer serialize its validated direction attributes instead of rewriting the opening tag. Installed before/after builds of the frozen 403-page historical corpus, with and without local search, match all 456 and 469 files respectively per deployment base. The real Japanese/Arabic collection matches all 14 files per base, and the frozen own site all 27. No change to generated browser assets. Runtime closure increases 2,673 bytes at build time; six paired full-process timing rounds give mixed results (root median 6.109→4.926 s; subpath 6.090→6.300 s), not a speed claim. See [source provenance and replay](../../benchmark/ssr-dogfood/README.md).

Actual Chromium 156 search and history proof repeats 32 scenarios, all 128 return/reload points and 28 keyboard-first cases, with exact prior counts/order/status; no persisted BFCache event observed. The current own site's new release note changes only release-notes HTML, search HTML and manifest at both mounts. All 120 tests, both updated self-site mounts and strict installed TypeScript 5.9.3 NodeNext/Bundler checks pass. No new public configuration, type declaration or browser runtime.

## 0.39.1 — use Lume.js for optional local interaction

Lume Docs uses the exact official Lume.js 2.8.0 runtime for local search, optional clipboard controls and its isolated counter demonstration. The first auto-tracked effect implementation had a real 100-rerun loop-guard console error; explicit query watch fixes it without modifying upstream. The rejected 0.39.0 comparison and reproduction remain recorded alongside the corrected evidence. All 123 tests and both self-site check/build mounts pass, public declarations are unchanged and installed strict TS checks pass.

Both 456-file historical default builds remain byte-identical, no ordinary JavaScript added. On optional title search actual cold gzip script bodies increase 1,777→11,861 B; warmed cross-mode navigation reuses the shared runtime, and warmed cross-copy pages transfer zero script bytes. Corrected real versioned/localized browser history, clipboard, counter, CSP and 64 scoped Axe checks pass (zero detected violations, no conformance claim). Corrected build/watch timings are mixed. On the pinned 968-page Python title stress, all four median frame proxies improve but two p95s regress and JS heap increases; the 111-page body/word guide medians worsen. See [complete measured migration, raw receipts and limitations](../../benchmark/lume-js-dogfood/README.md). A smaller exact-source build and application-level no-op update optimization merit separate evaluation, not a current speed or size claim. No runtime changes to either upstream library.

## 0.39.2 — ship a smaller Lume.js subset

The shared optional browser asset uses seven actual Lume.js 2.8.0 exports from the verified release source, reproducibly bundled with pinned esbuild only by maintainers. The MIT license, release provenance and default script-free pages are kept. All six generated search app scripts remain byte-identical to 0.39.1; the attempted no-op guard was rejected after mixed real timing and A/A noise controls.

The single shared asset falls from 23,239 to 12,820 raw bytes (8,698→5,289 gzip, 8,922→5,408 Brotli). Actual cold gzip title search script transfer is 11,861→8,452 B; optional code copy is 9,791→6,382 B. Warm cross-mode and copy transfer are unchanged; no script on ordinary pages. Frozen historical defaults match all 456 files per mount. Search/copy/localized and four Python search configurations change just the shared asset. Installed final Python outputs match the measured bundle-only browser diagnostic exactly. No claim of faster interaction, build or watch; timings are mixed and the final small build sample is slower. See [the complete optimization evidence, rejected guard, A/A and raw receipts](../../benchmark/lume-js-optimization/README.md).

All 123 tests, both site mounts, final native clipboard/counter/CSP, 32 browser history scenarios (128 restored states), and 64 scoped Axe scans pass. No persisted BFCache observation or accessibility conformance claim. The final same-output A/A showed large tail variation even for identical scripts; the smaller transfer is the established advantage.

## 0.40.0 — optional local request-time delivery

The public Node `serve` API and CLI prepare one validated generation, then render known articles with Lume SSR only when requested. No generated article files, source reload, arbitrary project file serving, public binding or new browser scripts. The static default still matches all 456 historical files at each mount (474 per enhanced historical mount). Tested against the actual installed API and CLI: 846 reading pages across six real fixtures, 1,038 byte-equivalent HTTP files, browser search/bookmarks/version and language links, clipboard, JS-off and scoped accessibility checks. All 127 tests passed.

Three paired local trials show request-time readiness around 4.3–4.6s and 267–279MiB RSS versus a prebuilt local server ready in 0.24–0.33s and 44MiB. Warm request latency is close, but request CPU increases. Static remains the recommended default; no production-hosting, cache or speed claims. [Real inputs, measurement limits and replay](../../benchmark/node-serve/README.md).

## 0.44.4 — copy an emitted heading fragment into Markdown

The [copied heading permalink study](../../benchmark/copied-heading-links/README.md) uses an original Japanese Rust Book link and heading from a pinned chapter plus independently authored copies of the actual generated outline fragment. It checks installed 0.44.3 and 0.44.4 at root and subpath with static preview, on-demand serving, startup prerender and JavaScript disabled in Chromium.
