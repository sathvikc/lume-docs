# External documentation checks

These scripts and notes record checks of Lume Docs against real documentation from other projects. Each Markdown file here explains one check, its pinned sources and how to run it.

## Checks that run against the current package

Run these against a freshly installed tarball (`LUME_INSTALLED_CLI=/absolute/project/node_modules/lume-docs/src/cli.js`):

- `verify.mjs` and `verify-home.mjs`: the external fixtures and the landing page.
- `verify-format-layouts.mjs`: unsupported formats are refused and drafts are rejected.
- `verify-accessibility-browser.mjs`: axe-core and Chromium on the own site; it also needs `LUME_PLAYWRIGHT`, `LUME_CHROMIUM` and `LUME_AXE` (see [ADOPTERS](../../docs/design/ADOPTERS.md)).

## Records of a specific version

The other `verify-*` scripts are receipts for the version they name. Most assert an exact `--version` (for example 0.32.3 or 0.33.1) or compare the output of two historical packages byte for byte, so they fail on later versions by design. Some also need an exact tool version, such as Graphviz, Matplotlib, pandoc or PyMuPDF. To repeat one on a newer package, change its version pin and expect new shared files such as `_lume/lume.global.js` in the output. They are not run in CI.
