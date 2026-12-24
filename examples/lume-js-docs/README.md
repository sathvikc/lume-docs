# Try the current Lume.js documentation

The combined fixture imports the original Lume.js site's 403 documentation
pages across ten pinned source versions. It preserves the latest
`/docs/`, unreleased `/docs/next/` and eight older major/minor paths, along
with all 46 legacy directory redirects.

- Latest release v2.7.0: [7c25ae3](https://github.com/sathvikc/lume-js/tree/7c25ae37a895cc199c3c706bbf8f6b71e7eb627e)
- Current main: [d03d08b](https://github.com/sathvikc/lume-js/tree/d03d08b05336e83635b9eafefc8f39daddde182f)
- Older releases: 2.6.2, 2.5.0, 2.4.0, 2.3.1, 2.2.1, 2.1.0, 2.0.1 and 1.0.0.
  Exact commits are listed in [import-all.mjs](import-all.mjs).

The original site chooses the newest stable patch from each minor line
that contains a docs README, with main separate when HEAD is not the
latest tag. This recipe pins the actual resulting version set instead of
silently changing it if a new tag is added. It is a complete docs-route
fixture, **not a replacement for the full website**.

## Build

From a Lume Docs checkout:

```sh
npm ci
git clone --no-tags https://github.com/sathvikc/lume-js ../lume-js
cd ../lume-js
git checkout --detach d03d08b05336e83635b9eafefc8f39daddde182f
# Fetch only the release refs that this ten-version recipe pins.
git fetch --no-tags origin \
  refs/tags/v2.7.0:refs/tags/v2.7.0 refs/tags/v2.6.2:refs/tags/v2.6.2 \
  refs/tags/v2.5.0:refs/tags/v2.5.0 refs/tags/v2.4.0:refs/tags/v2.4.0 \
  refs/tags/v2.3.1:refs/tags/v2.3.1 refs/tags/v2.2.1:refs/tags/v2.2.1 \
  refs/tags/v2.1.0:refs/tags/v2.1.0 refs/tags/v2.0.1:refs/tags/v2.0.1 \
  refs/tags/v1.0.0:refs/tags/v1.0.0
npm ci
npm run build
node site/build.js --base /lume-js/ --out ../original-site
cd ../lume-docs
node examples/lume-js-docs/import-all.mjs ../lume-js ../original-site ../all-docs /lume-js/
tarball=$(npm pack --silent)
cd ../all-docs
npm install -D "../lume-docs/$tarball"
npx lume-docs check
npx lume-docs build
npx lume-docs preview
```

Adjust directory names to match your checkout. Use `/` for the domain root.
The importer creates new directories and records original source checksums in
`source-manifest.json`. It does not modify the original Lume.js repository.

The old site's generated redirect manifest supplies the 46 latest-release
redirect paths and targets. Existing heading IDs are retained, including
external bookmarks. Grouped navigation uses native disclosure widgets
without browser JavaScript; only the active group's links are initially
visible. The two tutorial finished-code disclosures are supported using
plain-text summaries and safe Markdown children, not arbitrary HTML.
The marked generated GitHub navigation footer is suppressed in favor of
the same manifest's previous/next controls.

Every collection has its own immutable Git source, navigation and
source-relative links. The version chooser preserves the current document
when it exists in the selected version, or clearly links to that version's
introduction. Main and older versions are marked noindex, as in the
original site. Omitted linked files remain pinned GitHub links. No personal
files are copied. The chosen pages contain no images or frontmatter;
safe raster and download fixtures remain covered by tests.

**Historical exceptions:** v1.0.0's docs README refers to
`getting-started/installation.md`, `getting-started/quick-start.md` and
`getting-started/core-concepts.md`, none of which exist in the v1.0.0 Git
tree. The importer explicitly records only these three exceptions at
commit `0efc4f4381602c0a60dce5e12380bc7c337c8530`. The labels remain visible
with “not available in this version”; content from later releases is
never substituted. Build and check report the missing links; unused
exceptions fail.

## Verify

From the Lume Docs checkout, provide an installed Playwright Core module
and Chromium executable:

```sh
PLAYWRIGHT_CORE=/absolute/path/to/playwright-core/index.mjs \
CHROMIUM=/absolute/path/to/chromium \
node examples/lume-js-docs/verify-all.mjs ../lume-js ../original-site "$(pwd)/src/cli.js"
```

Use an absolute installed CLI path to test the packed package. The verifier checks every page at root and subpath, including route order,
source bytes, code blocks, original heading IDs, all local link targets and
version links. It also runs representative Chromium version selection,
keyboard navigation and all legacy redirects. It uses the HTML parser
already installed for the original Lume.js site build.

## Still needed for a full migration

| Existing website feature | Status |
| --- | --- |
| All 403 docs pages, ten pinned versions, manifest order, noindex and version selector | Implemented in combined fixture |
| 46 legacy directory redirects | Implemented |
| Home (static content and source only) | Opt-in combined landing fixture, see below |
| Versions catalogue | Opt-in combined fixture, see below |
| Legacy SPA hash/query/404 fallbacks for docs and explicit aliases | Implemented in combined fixture (requires browser JavaScript) |
| Split changelog | Opt-in combined fixture, see below |
| Example catalogue and pinned source downloads | Opt-in combined landing fixture, see below |
| 11 runnable demos, interactive home counter, llms files | Not migrated; links to the existing live site are explicit |
| Per-version title/heading search and sitemap | Opt-in; see verifier below |
| Syntax highlighting, copy buttons and custom site chrome | Not migrated |

Incoming fragments are preserved on directory redirects by a small
hash-restricted script, but the meta refresh and link remain usable with
script disabled. The combined importer now enables `legacySpa`: the generated root and 404
pages resolve the original SPA's `#/docs/api-state#heading`, `?_r=/docs/api-state`
and stale `/docs/<old-slug>/<child>` forms using the same 46 aliases and all
403 real routes. The `/compare` alias retains its configured `#when-it-fits`
fragment. Ordinary documentation pages stay script-free. With JavaScript
disabled, the fallback links to the documentation introduction, not a guessed
bookmark destination. The old `/examples` hash fallback is intentionally not
redirected by this docs-only fixture because that route is not present. The
remaining non-doc routes still prevent a complete website migration.

To verify each legacy form with the installed package and a real browser:

```sh
PLAYWRIGHT_CORE=/absolute/path/to/playwright-core/index.mjs \
CHROMIUM=/absolute/path/to/chromium \
node examples/lume-js-docs/verify-legacy-spa.mjs ../lume-js ../original-site /absolute/path/to/installed/lume-docs/src/cli.js
```

The verifier uses the pinned generated aliases and current heading IDs;
checks each hash/query/stale child redirect where applicable at both mounts;
and checks no-JavaScript entry links and rejected routes. It does not deploy
or configure a host's custom 404 behavior.

## Example catalog

`node import-examples.mjs /path/to/lume-js /path/to/new-project /lume-js/`
imports the documented eleven example entries from pinned main commit
`d03d08b05336e83635b9eafefc8f39daddde182f`. It writes Markdown catalog pages
with links to the original live demo and exact pinned HTML, JavaScript and shared
CSS source downloads. A source manifest records every copied file's SHA-256.
The old `repeat-test` fixture is not a public demo and is not copied.
The current live demo links are not version-pinned. No script runs inside the
catalog, and no remote assets are embedded. These downloads need the original
checkout or tooling to run.

With an installed Lume Docs CLI, `cd /path/to/new-project` and run
`lume-docs build`, then `lume-docs preview`. The catalog occupies
`/examples/` under the configured base. It is a standalone adoption check,
not an in-place replacement of the existing versioned Lume.js website.


## Verify public discovery metadata

After installing the packed generator in a separate consumer project,
run the discovery verifier (requires the Lume.js checkout's installed
`parse5` and Python 3 for independent XML parsing):

```sh
node examples/lume-js-docs/verify-discovery.mjs ../lume-js ../original-site ../consumer/node_modules/lume-docs/src/cli.js
```

This recipe imports the same 403 pages, enables `siteUrl`, `sitemap` and
local search, and checks both root and `/lume-js/` deployments with a
reserved example domain. All 47 latest documentation URLs must match
the pinned original sitemap's documentation subset; 356 other pages,
46 redirects and ten noindex search pages must stay out. It verifies
all canonical links and serves each sitemap-listed page through the
packed CLI's loopback preview. The original sitemap has 16 further routes
outside this docs-only importer; the result does not claim full-site parity.
No site is deployed and no crawler is contacted.


## Version catalogue

Run the same pinned ten-version importer with the optional site-wide landing
collection:

```sh
node examples/lume-js-docs/import-versions.mjs ../lume-js ../original-site ../catalogue-docs /lume-js/
```

The additional `/versions/` page is generated Markdown, not copied source
content or a client widget. Its ten rows use the same pinned version paths,
release refs and release dates (Git commit dates) as the original site's
version table. The source-manifest remains unchanged: the generated page
has separate provenance in `versions-catalogue.json`, with hashes of the
three original site-builder source files, source commit and generated Markdown.
Every documentation version links to the catalogue in the header, but the
catalogue is not included in the version chooser. There is no chooser on the
catalogue itself and no search index for it.

Install the packed CLI in a separate consumer, then compare against the
original site's rendered version table and verify all 403 original source
hashes, the 404 generated content routes, 48 sitemap entries (47 current
docs plus the catalogue), and actual JavaScript-disabled browser navigation:

```sh
PLAYWRIGHT_CORE=/absolute/path/to/playwright-core/index.mjs \
CHROMIUM=/absolute/path/to/chromium \
node examples/lume-js-docs/verify-versions.mjs ../lume-js ../original-site /absolute/path/to/installed/lume-docs/src/cli.js
```

The verifier expects the original pinned build under `/lume-js/`. A reference
render of its pinned `versionsPage()` template with the pinned release set
also suffices for this table comparison. It does not compare site chrome,
claim original-site deployment, or migrate the remaining 15 non-doc sitemap
routes, including the split changelog and runnable demos.


## Split changelog

To add the two release-notes pages to the version catalogue fixture:

```sh
node examples/lume-js-docs/import-changelog.mjs ../lume-js ../original-site ../release-docs /lume-js/
```

The source is the exact pinned working-tree `CHANGELOG.md` at
`d03d08b05336e83635b9eafefc8f39daddde182f`, not the latest live release.
Like the original site, the current page contains stable 2.x releases and
Unreleased; 2.0 pre-releases and 1.x/0.x use `/changelog/older/`. Both
pages contain the full 26-release index, with old public fragments intact.
The two generated pages use Markdown and ordinary links; no JavaScript is
needed. Repeated section IDs on the older page retain their suffixes from
the unsplit original source. The original 403 docs files and ten-version
source manifest remain byte-identical. Explicit `githubSource.localRoutes`
map the 13 documented changelog links to the shared page, as the pinned
original builder did. All other omitted-source links still resolve to
their individual pinned commits. Separate `changelog-source.json` records
source and output hashes, release-index destinations and preserved IDs.

The verifier compares the actual original site's two generated changelog
pages, not a copy of the migration algorithm. It tests both deployed base
paths, exact source bytes, all release section IDs and text, historical
links, sitemap membership, and actual JavaScript-disabled browser navigation:

```sh
PLAYWRIGHT_CORE=/absolute/path/to/playwright-core/index.mjs \
CHROMIUM=/absolute/path/to/chromium \
node examples/lume-js-docs/verify-changelog.mjs ../lume-js ../original-site /absolute/path/to/installed/lume-docs/src/cli.js
```

The optional combined fixture builds 406 Markdown pages and 50 sitemap
entries (47 current docs, the version catalogue and two changelog pages).
The three existing historical link exceptions remain unchanged. This is a
content, link and fragment migration, not pixel parity with the original
site's drawer. The remaining 13 original non-doc sitemap routes (home,
example catalogue, eleven runnable demos) and other full-site features still
need work. No site is deployed. Existing old bookmarks that name the
original split page and heading are retained; this does not invent a new
fragment router for pre-split or incorrect page paths.

## Static home and integrated example catalogue

To add the original landing routes on top of the split changelog:

```sh
node examples/lume-js-docs/import-landing.mjs ../lume-js ../original-site ../landing-docs /lume-js/
```

The same ten-version snapshot is kept. The homepage at `/` uses the
existing Markdown landing layout. It preserves the original hero actions,
four section fragments, six feature descriptions, installation snippets,
home demo source, Node example and the five package-size rows. Sizes and
browser versions come from the pinned v2.7.0 metrics file, not the current
live release. The interactive counter is shown as fenced source only,
not as a running component.

The integrated `/examples/` lists the eleven original examples in their
four groups, with their descriptions and API names. Its live-demo links
are explicitly external to the current public site and are not pinned.
Its 23 inert source downloads (HTML/JS for each entry plus shared CSS)
are byte-identical to the pinned checkout. They are not standalone
runnable HTML. No local executable demo is generated; the eleven original
runnable example routes remain outside this migration. No remote assets
or scripts are embedded.

Both pages use `versioned: false`, so the ten documentation choices stay
unchanged. The home and examples navigation links are shared with the
documentation pages, and docs search is accessible from normal docs.
The root page keeps the existing opt-in legacy route script, so old
`#/examples` and docs bookmarks work; the new catalogue is script-free.
Ordinary links, reading and downloads work without JavaScript.
Separate `landing-source.json` records the exact pinned file and
generated Markdown hashes.

With the installed package, compare against the actual original pinned
full build at both mounts:

```sh
PLAYWRIGHT_CORE=/absolute/path/to/playwright-core/index.mjs \
CHROMIUM=/absolute/path/to/chromium \
node examples/lume-js-docs/verify-landing.mjs ../lume-js ../original-site /absolute/path/to/installed/lume-docs/src/cli.js
```

This optional combined recipe builds 408 reading pages with 52 of the 63
original sitemap routes. It checks the original section and catalogue
content, all 403 source files, pinned download bytes, native keyboard
navigation, actual source download and legacy links. It does not deploy
the site or replicate its styling. The remaining eleven original routes
need a deliberately isolated, trusted runnable-example strategy; any future
interactive support must not execute arbitrary Markdown or source downloads.
