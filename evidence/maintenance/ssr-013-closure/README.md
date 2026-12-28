# SSR 0.13.0 compatibility check

**Decision: keep the existing renderer pin.** Lume Docs' four vendored SSR runtime modules and license, originally taken from 0.11.2, are byte-for-byte identical to those in the independently reviewed [SSR 0.13.0 archive](https://github.com/sathvikc/lume-ssr/blob/47b0a704dc20189ae0a6d22998c48fc2864fff6a/evidence/releases/0.13.0/package.json). Docs imports the synchronous document renderer and escaping helper. It does not vendor the upstream TypeScript declarations affected by this release.

| Exact archive | Bytes | SHA-256 |
| --- | ---: | --- |
| Docs 0.44.14 | 299,590 | `5e5870b082861c0880bb5719b3f24f6e5519793f9935603a60d3f609139b12d6` |
| SSR 0.13.0 | 82,951 | `7ddaaf3fb79bf883b2b3735f51b668e70aa6324fe3c42643265ba9677bc8ac09` |

An isolated installed-package mirror received the four exact extracted runtime files and license from the new archive. All 122 installed Docs files then matched the original package, including the truthful 0.11.2 provenance. No source or package metadata is changed.

## Actual delivery proof

Both installed copies built the current Docs site and the actual SSR 0.13.0 site (15 pages and 11 screenshots, prepared with its existing site script and config).

| Site | Base | Identical files | Raw output bytes |
| --- | --- | ---: | ---: |
| Docs | / | 31 | 355,853 |
| Docs | /lume-docs/ | 31 | 362,763 |
| SSR | / | 36 | 664,032 |
| SSR | /lume-ssr/ | 36 | 669,711 |

All 134 generated files per copy are identical. Both copies pass 756 combined GET/HEAD pairs through the actual static preview, request-time serve and selected prerender modes, plus 24 missing-route responses. In 24 Chromium cases, reading screenshot hashes, actual search-result order and activated links match. Generated browser JavaScript is unchanged: 21,204 raw, 8,453 gzip and 7,534 Brotli bytes per site/mount (sum of per-file compression sizes, not measured network transfer).

No speed improvement is claimed because the actual used source and outputs are identical. No new version, pin rewrite or release is justified. This is compatibility evidence, not a claim that Docs now vendors the full SSR 0.13.0 package.

[Exact receipts](receipt.json) · [Replay script](../../../benchmark/ssr-013-closure/verify.mjs)

The script repacks both exact archives, compares the extracted closure and runs the same sites through both isolated installed copies. Use an exact SSR approval checkout and the byte-identical Docs 0.44.14 package; set `CHROMIUM` to an installed Chrome for Testing executable. No deployment.
