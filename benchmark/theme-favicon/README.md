# Browser-tab icons at a project base

The reviewed baseline is Lume Docs 0.43.0 at [7b15ec8](https://github.com/sathvikc/lume-docs/commit/7b15ec8c36ccb9576247a3b575b1e26394a4c5d5). [Starlight accepts a favicon in its public directory](https://starlight.astro.build/reference/configuration/#favicon). [VitePress documents a link in its head configuration](https://vitepress.dev/reference/site-config#head). [The HTML Standard allows a browser to try the origin-root icon](https://html.spec.whatwg.org/multipage/links.html#rel-icon). The baseline probe checks that actual request on a reading page, including when the generated file is available under the deployment base or a version's `_assets/` directory.

Pack the reviewed and candidate checkouts with `npm pack --ignore-scripts`. Install each tarball in a separate disposable project. Pass the two installed `lume-docs` directories, a path for a new fixture directory, and local Playwright and Chromium binaries:

```sh
node benchmark/theme-favicon/probe.mjs \
  OLD_PACKAGE NEW_PACKAGE NEW_WORK_DIRECTORY PLAYWRIGHT_CORE_INDEX CHROMIUM
```

The probe uses two original synthetic 16×16 PNGs and a one-entry ICO. It records native favicon GETs at a local HTTP forwarding server because the browser does not necessarily report them in the page's request events. It checks reading HTML, byte and MIME agreement between GET and HEAD, collection overrides, preserved strict shells, and the watched update, deletion and recovery cycle. The fixed 404 file itself is HTTP 200 in static preview and HTTP 404 in serve; the missing route returns 404 in both.

## Results

Node 24.22.3, Chromium 156.0.8078.79 and Playwright Core 1.62.1. Chromium ran headless against loopback fixtures with its own sandbox disabled because the Cloud guest's setuid helper could not start it. The probe recorded the native requests and response types. It did not inspect tab-strip pixels or run another browser engine.

- Four baseline browser runs requested `/favicon.ico`. Only the single-source root mount had an icon there. The other requests returned 404 even though the file was available at its mounted or collection asset path.
- Forty-eight candidate runs covered root and project mounts, static preview, request-time serve and selected startup prerender, with JavaScript on and off. The reading pages and trusted demo parents fetched their explicit same-origin PNG or ICO. The explicitly cleared collection had no link and still made the browser's origin-root fallback request. Every reading response matched the built HTML bytes. Both asset types passed GET and HEAD checks. Search, redirects and fixed error HTML matched the baseline bytes; search and demo CSP were left as configured before the change.
- Installed watched preview served a new digest after the PNG edit, returned 404 for the prior URL, kept serving the last valid page and icon after deletion, and restored the original link and bytes when the file returned. Both mounts passed. Repository tests also cover inherited icons, opting out, overlapping logo bytes, case-insensitive output collisions, and invalid project paths.
- The npm tarball measured 291,350 → 292,410 bytes (+1,060), including updated documentation. The 117 installed package files totaled 352,724 → 353,842 bytes with gzip and 295,841 → 296,797 bytes with Brotli, summed per file with Node defaults. The bundled browser script stayed at 12,820 bytes raw, 5,289 gzip and 4,798 Brotli. On the synthetic reading pages, the icon link added 126–149 raw HTML bytes, 85–93 gzip bytes or 64–80 Brotli bytes, measured by compressing the complete page with and without the link. The separate icon transfer uses the author's image bytes. No HTTP compression was enabled for these measurements.

## Default output checks

All 135 repository tests passed. The self-site checked and built at `/` and `/lume-docs/`. Comparing the two installed packages on the reviewed self-site source produced 31 identical files per mount. The replay with the updated documentation and sitemap produced 32 identical files per mount, including 30 public files checked with HTTP GET and HEAD in each serve mode. That replay also passed 16 Chromium reading and demo contexts. The two-package CLI init and rich configuration replay compared another 46 identical files. The installed declaration passed strict JS and TS tests and completion checks in TypeScript 5.4.5 and 5.9.3.

Tarball SHA-256 values were `2af6a5af6c9a4a591ca51f32d8b6cecdfdc23762b2846342f9831ffc226d3f6d` for 0.43.0 and `e9ddc01890f447d911c60dd180db8912867ddc71780b033a0a3c954598b38f84` for 0.44.0.

The real [Lume.js v2.8.0 docs](https://github.com/sathvikc/lume-js/tree/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd) replay used the [existing ten-version import](../../examples/lume-js-docs/README.md#separate-released-site-smoke-test-v280) and [byte comparison](../locale-search/verify-default-corpus.mjs). All 403 source pages were included. Both installed packages reported the same three pinned unavailable v1.0.0 links. The generated files were identical within each row. The hashes identify sorted filename and SHA-256 manifests.

| Base | Search | Files | Manifest SHA-256 |
| --- | --- | ---: | --- |
| `/` | Off | 459 | `50e62a1222196121bcc2fa41f4b291a19ef95c7e8a89f7fd0de401fcccf558e4` |
| `/` | Title | 472 | `2ac7b10a9113d7a8654750af7a4eac181fe70a4514bf04cb15892faaa56b36d6` |
| `/` | Body | 472 | `da4eabfb6f2bf62f00aed069672723730d129b3b559959d151f3138813d115c9` |
| `/lume-js/` | Off | 459 | `bf698926aef6dd0d8127e382bee9eaccccde2d7a73af2aae7b2cd2e4f307` |
| `/lume-js/` | Title | 472 | `5123d7a2021651c7e5001407bd1c381b021968454ad30eb96328b8954a6ad384` |
| `/lume-js/` | Body | 472 | `6574ac26a515c38cec14632939aa0f4a8ed20e90e7896e9debbc3c29fcb90d16` |
