# Recover from missing documentation pages

GitHub Pages [serves a custom 404 file](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-custom-404-page-for-your-github-pages-site). [Docusaurus locale error guidance](https://docusaurus.io/docs/3.9.2/i18n/tutorial) distinguishes hosts that can route separate language error pages from hosts that return one file. [Starlight custom 404](https://starlight.astro.build/guides/customization/#custom-404-page) supports a deliberately authored error page. Lume's standard fallback remains one static, script-free file, with explicit links rather than inferred missing-page destinations.

## Pinned sources

- [Rust Book English data types](https://github.com/rust-lang/book/blob/0dc9b6b273e51160f839868c1b8287a4e4221cec/src/ch03-02-data-types.md) blob `b95f01913d25096145df62f13cd67b903fa2d11b`.
- [Rust Book community Arabic translation](https://github.com/Khaled-Ghallab/book-rust-ar/blob/f01222ab7c286f478053bd39b762f3c8603e85f3/src/ch03-02-data-types.md) blob `64dbcc773809d12a482e0f3e5f71b731436e6983`.

The fixture uses the actual title and first paragraph from each licensed source, MIT license blob `25597d5838fa4cd7ff5c3c2bb1d1b4c3731eda7f`, and pinned attribution. The separate archived entry is a synthetic version label, not a purported historical edition. No upstream content is committed.

The real historical Lume.js corpus is imported using the established [2.8.0 recipe](../lume-js-docs/README.md#separate-released-site-smoke-test-v280), pin `d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd` plus nine other released versions.

## Replay

Install the exact old 0.32.2 (5aa3efad) and new 0.32.3 tarballs into separate disposable consumer directories. Use Playwright 1.64.1 and sandboxed Chrome for Testing headless shell 156.0.8078.4 (see [browser setup](rtl-versions/README.md)).

```sh
node examples/external-docs/verify-404.mjs /path/to/rust /path/to/arabic /path/to/old-consumer /path/to/chrome /path/to/playwright/index.mjs baseline
node examples/external-docs/verify-404.mjs /path/to/rust /path/to/arabic /path/to/new-consumer /path/to/chrome /path/to/playwright/index.mjs candidate
node examples/external-docs/verify-historical-404.mjs /path/to/imported-lume-js /path/to/old-consumer/node_modules/lume-docs/src/cli.js /path/to/new-consumer/node_modules/lume-docs/src/cli.js /path/to/chrome /path/to/playwright/index.mjs
```

## Observed

Real loopback preview, no-JS 320px Chrome, root/project subpaths: eight scenarios each package. Plain single-source and multi-collection misses had no recovery links before; now they have two and five respectively. Localized entry had one link, now five. The opt-in legacy case remains one link with existing behavior. Native keyboard activation reaches the entry, enabled entry search and explicit archived entry. Arabic root language/dir and explicit author label attributes are preserved; a hostile-looking collection label displays as inert text. No missing route is reflected, guessed or redirected. The normal 404 is noindex, no canonical, static CSP and no script. Disabled search stays absent; 404 is excluded from sitemap and manifest.

32 valid missing GET/HEAD pairs per package, exact generated body where applicable, correct status 404, MIME/cache/nosniff, HEAD empty. Direct request to existing `404.html` is 200 because it is a real file. 68 rejected malformed, control, hidden, encoded path, Host, method and out-of-base requests per package preserve the exact constant response. Missing fallback, symlinked fallback and invalid ownership also preserve the constant (including direct symlink path); fixed sentinel is never served. Local ownership/realpath checks assume no hostile concurrent filesystem modifications. No production host behavior was tested.

Real ten-version Lume.js corpus: 459 output files at each deployment base with legacy mode, all byte-exact including legacy error pages and 46 redirects. With legacy off, 458 files each and only `404.html` changes (457 unaffected each base). Both actual imported `/docs/installation/` redirects still reach the correct installation page without JavaScript; appending a controlled removed child yields normal 404 without guessing, then the explicit 2.7 version entry works. Three pre-existing 1.0.0 unavailable-link exceptions unchanged. No additional CSS, runtime dependencies or config option. No screen-reader, production host or universal locale routing claim.
