# Content type for supported uppercase asset suffixes

The accepted source suffixes were already case-insensitive, but the local preview, watched preview and request-time server used an exact lowercase HTTP content-type table. An actual `manual.PDF` or `diagram.PNG` was copied to the correct URL but served as `application/octet-stream` with `nosniff`. The correction shares a small lookup for the supported raster/PDF/TXT extensions; generated `.html`, `.css`, `.js`, `.json` and `.xml` types remain exact lowercase. It does not change the source allowlist, case-sensitive output keys, URL resolution, source-download routes or watched HTML revision/refresh gate.

## Actual before and after

Original authored 16×16 images (Pillow 13.0.0, PNG/JPG/JPEG/GIF/WebP/AVIF/ICO), a generated one-page PDF and plain text, each copied under lowercase, uppercase and mixed-case suffixes with distinct filenames. A trusted uppercase theme logo/favicon and CSS already emit lowercased generated suffixes; a local `sample.JS` remains inert at `_downloads/sample.JS/source.txt`. No third-party media is committed. The probe uses actual installed 0.44.5 and 0.44.6 CLI, Node 24.24.0, both `/` and `/package/`, ordinary preview, `preview --watch` and `serve`.

- 186 GET/HEAD pairs per version (27 source assets plus 4 generated/reading controls per mode/mount). All 108 uppercase/mixed source-asset pairs change from `application/octet-stream` to their existing correct MIME. Lowercase and generated controls unchanged; `nosniff`, status, method/body semantics, filename casing, and all 36 generated output files per mount match. Two additional edited uppercase TXT pairs also correct the type during watch; restoring the file returns the original generation exactly.
- Direct unknown/wrong-case and encoded slash, backslash, dot traversal paths still reject in these Linux runs. Manually added uppercase `.HTML`, `.JS` and `.CSS` in already-owned static output remain octet-stream in preview/watch, are not refreshed as HTML and are not in the serve snapshot. Unsupported `.HTML/.JS/.CSS/.SVG` source files and a symlink to a private sentinel fail build without changing prior output.
- Actual Chromium headless shell 156.0.8078.4 with Playwright Core 1.64.1, JS disabled, all 21 images decode at 16×16 in each of the 12 browser contexts (both versions, modes and mounts). Both versions already decode the images; this proves no decoding regression, not a visual improvement. PDF content type is verified at HTTP only, no PDF viewer or download UI behavior is claimed. Browser sandbox disabled in local cloud guest. No new browser JS or external requests.
- Same frozen real 0.44.5 own-site source: 31 output files byte-identical per mount. All 143 tests and both current own-site check/build mounts passed. No full 403-page historical corpus replay; generator output logic is unchanged, only local response types corrected.

[Before receipt](baseline.json) · [After receipt](candidate.json) · [Comparison](summary.json) · [Own-site parity](own.json). The public package tar SHA-256 is `614cdba74623035befe8020fd8f0c28e2ff41f7c30a2cbbf4279d79a8606ac62`, 117 → 118 members (one shared internal lookup added), compressed 294,664 → 294,840 B, unpacked 932,517 → 932,906 B. Changed only CLI, serve, shared content-type helper, package version and two docs. No new dependency or API; no performance claim.

## Replay

Pack each version and install separately. Use Pillow 13.0.0 and the locally installed Chrome/Playwright driver only for the disposable benchmark. All generated fixture files and sites stay local.

```sh
python benchmark/asset-content-type/make-fixtures.py NEW_FIXTURE_DIR
node benchmark/asset-content-type/probe.mjs OLD_CLI NEW_FIXTURE_DIR baseline PLAYWRIGHT_ENTRY CHROME_BIN > baseline.json
node benchmark/asset-content-type/probe.mjs NEW_CLI NEW_FIXTURE_DIR fixed PLAYWRIGHT_ENTRY CHROME_BIN > candidate.json
node benchmark/asset-content-type/own.mjs OLD_CLI NEW_CLI CHECKOUT > own.json
python benchmark/asset-content-type/compare.py baseline.json candidate.json
```

`OLD_CLI` and `NEW_CLI` are the absolute installed `node_modules/lume-docs/src/cli.js` paths. The optional two browser arguments can be omitted for HTTP-only testing; then no decoding proof is produced. The [internal evidence](evidence/headers.svg) is rendered from actual response header receipts rather than simulated terminal output. Regenerate with `python benchmark/asset-content-type/evidence/render_headers.py`. It was rasterized locally with Inkscape and visually inspected for legibility. This evidence is removable, excluded from package and website.
