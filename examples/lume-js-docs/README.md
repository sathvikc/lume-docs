# Try the current Lume.js documentation

This fixture imports two independent 47-page sites from the public Lume.js
repository. The released site keeps `/docs/` URLs; the current, unreleased
main snapshot keeps `/docs/next/` URLs. Both import the exact Markdown and
reading order from the corresponding Git commit's manifest.

- Latest release v2.7.0: [7c25ae3](https://github.com/sathvikc/lume-js/tree/7c25ae37a895cc199c3c706bbf8f6b71e7eb627e)
- Current main: [d03d08b](https://github.com/sathvikc/lume-js/tree/d03d08b05336e83635b9eafefc8f39daddde182f)

The original Lume.js builder at d03d08b produces 403 docs pages in ten
versions, 11 examples and 46 legacy redirects. This is an adopter fixture
for the latest and main docs, **not a replacement for the full website**.

## Build

From a Lume Docs checkout:

```sh
npm ci
git clone https://github.com/sathvikc/lume-js ../lume-js
cd ../lume-js
git checkout --detach d03d08b05336e83635b9eafefc8f39daddde182f
npm ci
npm run build
node site/build.js --base /lume-js/ --out ../original-site
cd ../lume-docs
node examples/lume-js-docs/import.mjs ../lume-js ../original-site ../latest-docs latest /lume-js/
node examples/lume-js-docs/import.mjs ../lume-js ../original-site ../next-docs next /lume-js/
npm pack
cd ../latest-docs
npm install -D ../lume-docs/lume-docs-0.3.0.tgz
npx lume-docs check
npx lume-docs build
npx lume-docs preview
```

Adjust directory names to match your checkout. Use `/` for the domain root.
Repeat the last four commands in `next-docs` for the main snapshot. The
importer creates new directories and records original source checksums in
`source-manifest.json`. It does not modify the original Lume.js repository.

The old site's generated redirect manifest supplies the 46 latest-release
redirect paths and targets. Existing heading IDs are retained, including
external bookmarks. Grouped navigation uses native disclosure widgets
without browser JavaScript; only the active group's links are initially
visible. The two tutorial finished-code disclosures are supported using
plain-text summaries and safe Markdown children, not arbitrary HTML.
The marked generated GitHub navigation footer is suppressed in favor of
the same manifest's previous/next controls.

The current docs link to omitted changelog, agent guide and llms text
files at the pinned original source. No personal files are copied. The
selected source pages contain no images or frontmatter; safe raster and
download fixtures remain covered by the generator tests.

## Verify

From the Lume Docs checkout, provide an installed Playwright Core module
and Chromium executable:

```sh
PLAYWRIGHT_CORE=/absolute/path/to/playwright-core/index.mjs \
CHROMIUM=/absolute/path/to/chromium \
node examples/lume-js-docs/verify.mjs ../lume-js ../original-site "$(pwd)/src/cli.js"
```

Use an absolute installed CLI path to test the packed package. The verifier
checks both snapshots at root and subpath, original route order, source
bytes, code blocks, all original heading IDs, local links, keyboard and
native disclosures, and legacy redirects.

## Still needed for a full migration

| Existing website feature | Status |
| --- | --- |
| Latest v2.7.0 documentation, manifest order and legacy directory redirects | Implemented in fixture |
| Main documentation under /docs/next/ | Implemented in separate fixture |
| Eight older minor lines (2.6.2, 2.5.0, 2.4.0, 2.3.1, 2.2.1, 2.1.0, 2.0.1, 1.0.0) | Need combined version sources, per-version fallback nav and version switching; 309 remaining docs pages |
| Home/versions pages; version links to equivalent page or version intro | Not migrated |
| Split changelog, legacy SPA hash/query/404 fallbacks | Not migrated |
| 11 live examples, pinned JS/CDN imports, downloads, metrics, llms files | Not migrated |
| Per-version search index, sitemap, noindex on older/main pages | Not migrated |
| Syntax highlighting, copy buttons and custom site chrome | Not migrated |

Incoming fragments are preserved on directory redirects by a small
hash-restricted script, but the meta refresh and link remain usable with
script disabled. This does not implement the old SPA's hash-route or
`?_r=` fallback. No live deployment is safe until the remaining routes and
behavior are covered.
