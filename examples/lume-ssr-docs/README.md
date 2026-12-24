# Build the Lume-SSR documentation

This is a real six-page documentation site built with Lume Docs. It imports the
public README, changelog and four guides from Lume-SSR 0.1.1 at commit
[db2be5d](https://github.com/sathvikc/lume-ssr/tree/db2be5d732a924c6349e543c14c42c86828df419).
No source files are edited, and the SSR checkout is not modified.

From the Lume Docs checkout:

```sh
npm ci
git clone --branch evolution/standalone-ssr https://github.com/sathvikc/lume-ssr ../lume-ssr
node examples/lume-ssr-docs/import.mjs ../lume-ssr ../ssr-site /lume-ssr/
tarball=$(npm pack --silent)
cd ../ssr-site
npm install -D "../lume-docs/$tarball"
npx lume-docs check
npx lume-docs build
npx lume-docs preview
```

Adjust the tarball path if your Lume Docs checkout has a different name.
The importer expects a new directory. Use `/` instead of `/lume-ssr/` for a site
at the domain root. The unchanged Markdown files, commit and SHA-256 hashes
are recorded in `source-manifest.json`.

Each page links to its original pinned source. Links to included Markdown
become site links; the security guide, standalone example, design decisions
and benchmarks remain links to the pinned repository. Omitting them avoids
duplicating files outside the main documentation corpus. The source documents
contain no images; local image and download copying are covered by the
generator's fixture tests.

To repeat the browser and code-block checks from the Lume Docs checkout, use
a local Playwright Core module and Chromium binary. Axe is optional and runs
in a separate audit context.

```sh
PLAYWRIGHT_CORE=/absolute/path/to/playwright-core/index.mjs \
CHROMIUM=/absolute/path/to/chromium \
node examples/lume-ssr-docs/verify.mjs ../lume-ssr "$(pwd)/src/cli.js"
```

Pass the absolute installed CLI path instead to test the packed package.
The verifier checks the six pages at both base paths, code blocks against
original Markdown, every local URL and fragment, source-file existence,
keyboard skip links, narrow and wide viewport overflow, and 404 status.
Set `AXE` to the absolute `@axe-core/playwright` ESM entry point for optional
automated WCAG checks. Automated checks are not a full accessibility audit.
