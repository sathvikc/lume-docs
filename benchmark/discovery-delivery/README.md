# Verify production discovery metadata locally

**Decision:** keep the existing canonical, sitemap and language options. No new SEO feature or generator change is justified by this check.

The installed Lume Docs 0.44.4 package (`e04cf8262dc33a93638888b0f2207cfd62c96190b541b01899c0d065cadeb352` SHA-256) built its own 17-page site and the actual 15-page [Lume SSR documentation](https://github.com/sathvikc/lume-ssr/tree/b5e4ac67dad1948133881c5b4395ba4626ed5c3e/site). The latter uses its own public `site/prepare.mjs` in an archived checkout at `b5e4ac67dad1948133881c5b4395ba4626ed5c3e` (tree `a01621e169112df3f6e3a0323f554f54affcb7a2`, MIT), including 11 screenshots. No source was changed or redistributed here. Both sites use their own intended config with a **hypothetical production** origin, `https://docs.example.invalid:8443`, at root and a project subpath. Requests went only to local loopback, never to that origin.

- 64 real reading-page canonical URLs across four builds exactly matched each site's XML sitemap. The search and missing-page HTML contained `noindex`, no canonical and no sitemap entry. Neither site generated `robots.txt`, deliberately: subpath projects do not control the host's crawler policy.
- Installed `preview` served 126 non-dot, non-404 public-file GET/HEAD pairs (exact GET bytes, HEAD status and empty body) and returned the generated error body for unknown routes. Installed `serve` and homepage startup prerender returned all 260 public-file GET/HEAD pairs (exact GET bytes, HEAD status/length and empty body), including the 404 status/body. A JavaScript-disabled Chrome 156.0.8078.4 inspected reading, search and missing-page DOMs in all eight SSR/prerender delivery contexts (24 cases). The production canonical remained the declared origin rather than the loopback host. No hosting deployment or external crawler was contacted.
- A mismatched production base was rejected by all four subsequent builds before replacing the previous file hashes. This is not a new watch claim: watched preview already asks the user to restart after configuration edits; the existing suite covers last-good output and malformed config. All 139 tests passed, including the separate explicit current/historical collection, redirects, noindex and reciprocal eligible-language alternate controls. No new translation equivalence is guessed and no sitemap-only language annotations are needed.

Google Search Central's [canonical URL guidance](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls), [localized page guidance](https://developers.google.com/search/docs/specialty/international/localized-versions), and the [Sitemap protocol](https://www.sitemaps.org/protocol.html) explain why explicit absolute URLs, matching canonical and sitemap destinations, and reciprocal language links are useful. These checks establish local generated metadata and delivery consistency, not remote host behavior, indexing, traffic, rankings or a complete technical SEO audit. A sitemap helps discovery but does not guarantee indexing. `noindex` is not access control.

## Replay

Pack the approved Lume Docs source, install the archive into an isolated project, and use a pinned SSR checkout. Run `node site/prepare.mjs` in the SSR checkout first; the verifier consumes its `site` directory. Select a fresh local work directory and installed Playwright Core/Chromium executable:

```sh
node benchmark/discovery-delivery/verify.mjs . /abs/ssr/site EMPTY_WORK INSTALLED_LUME_DOCS PLAYWRIGHT_INDEX_MJS CHROME
```

The [receipt](results.json) records source and output hashes, file counts, one-off build/check observations and actual HTTP/browser checks at each mount. These timings are not a performance comparison. No package contents, dependencies, browser code, public docs or version changed.
