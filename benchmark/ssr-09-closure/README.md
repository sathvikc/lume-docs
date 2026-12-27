# SSR 0.9.1: the used closure is unchanged

**Decision:** keep Lume Docs 0.41.1, with its existing truthful 0.8.0 provenance pin. The actual four renderer modules and license used by Docs are byte-identical in approved Lume SSR 0.9.1. Updating only a version label would imply a capability that Docs does not use. Do not import unused JSX or diagnostics, add a dependency or configuration, or bump a release for this.

Exact approved [Lume SSR 0.9.1](https://github.com/sathvikc/lume-ssr/tree/90163fe6b2fd37362644a5e37f6983fd47c8a0a6) locally packed SHA256 5b8f448d486f070265cefb1e64838ab0490f2a4551e7be7ddaa4caea56fa0a80. Current Docs0.41.1 [research head](https://github.com/sathvikc/lume-docs/commit/63edf85e3cbb1d4cf9e02a9cbe09504cbb44f629), actual package SHA256 4129600c4e3a963f447a5eaa1693441df6d20423955cc70c75ebc82caf347b8e (289,549 bytes). [Exact closure receipt](closure.json) verifies upstream public render/utils export paths and no dependencies, all current [source hashes](../../vendor/ssr/provenance.json), licenses, and two independently installed consumers. The second disposable consumer receives byte-exact upstream0.9.1 copies. All 117 installed package files remain identical. Docs imports renderDocument and escapeHtml, with async/registration/utils closure; JSX and optional a11y/plugin/stream modules are deliberately absent. No changes to either upstream library.

## Adoption boundary

Docs Markdown is sanitized and does not expose Lume SSR JSX, arbitrary HTML, custom component creation, or the optional SSR diagnostics. The new custom-element ASCII spelling and diagnostic fix therefore do not change its public authoring surface. The existing reviewed trusted-demo contract accepts explicit author-owned literal markup/script/CSS in an isolated iframe; it does not call SSR JSX for that markup. [Actual custom demo controls](custom-demo.json) use a browser-native custom element named counter-demo_v1 with the existing approved Lume.js state/bindings. Eight contexts (both mounts, both identical installed variants, JS on/off) show the same generated body and native element in the sandbox, increment with JS on, readable initial value with JS off, and no element generated from raw Markdown. Actual browser customElements registration and denied external fetch pass. This is a proof of an **already supported trusted local author example**, not new general custom-element support or arbitrary Markdown executable content. No new product example or API.

## Size and targeted A/A

All values below are identical for both installed variants. Raw and independent per-file compressed sums using Node zlib defaults (not a tarball, CDN transfer or comparable browser minifier configuration).

| Scope | Raw bytes | gzip | Brotli |
| --- | ---: | ---: | ---: |
| Installed package, 117 files | 916,943 | 350,787 | 294,179 |
| JavaScript/mjs files in package | 383,979 | 141,867 | 122,528 |
| Used SSR modules, excluding license | 15,619 | 5,710 | 4,746 |
| Existing optional Lume.js browser asset | 12,820 | 5,289 | 4,798 |
| Own site root (32 files) | 336,374 | 113,868 | 93,390 |
| Own site project mount (32 files) | 343,394 | 114,061 | 93,671 |

[Own site replay](own.json) actual 17-page/five-asset check/build at root and project, all 32 generated files per mount exact. Normal serve and selected startup prerender in both variants return all 30 public files with matching static body/hash/status, GET-equivalent HEAD lengths, no hidden marker routes exercised as public. 16 real Chrome156.0.8078.4 browser contexts (both variants × mounts × delivery modes × JS on/off) pass ordinary script-free reading and actual Lume.js counter interaction/fallback, without unexpected external requests or page errors. Existing full pinned historical403/localized/own six-fixture evidence is [unchanged](../ssr-08-dogfood/README.md): same package, same source and output. A new large corpus replay was started but cloud scratch reset before completing; only this targeted own/demo/mode smoke was reconstructed. Do not claim a fresh full historical/localized replay.

Representative local A/A timings are deliberately not a performance comparison of different code. One check/build, one server startup per mode, 30 public GETs (HEAD interspersed) medians; one actual watched edit per variant/mount ([watch receipt](watch.json)) produces the same edited hash and exact restoration of all 32 files.

| Metric | Root baseline → closure | Project baseline → closure |
| --- | ---: | ---: |
| Build wall ms | 806→734 | 1,255→941 |
| Normal serve startup ms | 375→495 | 306→201 |
| Normal serve GET complete median ms | 1.64→1.60 | 1.01→.96 |
| Selected serve startup ms | 200→415 | 277→207 |
| Selected serve GET complete median ms | 1.01→.94 | .83→.90 |
| Watched save to rebuild ms | 654→766 | 652→781 |

Small ordered shared-host samples, no CPU/heap change asserted; exact identical code is the control, so observed timing differences are noise, not an upgrade or regression. No need to run a large performance campaign to measure a nonexistent runtime change. All [129 unmodified tests](tests.txt) pass; final repack is byte-identical SHA256 above. No changes in src, vendor, package, version, user documentation or defaults.

## Replay

Pack the exact approved SSR and Docs checkouts independently, install Docs in two fresh consumers, and use the existing pinned Chromium archive and Playwright Core 1.64.1. Run these research-only commands (the second installed consumer and generated work directories are disposable):

```sh
node benchmark/ssr-09-closure/verify.mjs OWN SSR_TARBALL OLD_PACKAGE NEW_PACKAGE DOCS_TARBALL
node benchmark/ssr-09-closure/own.mjs OWN WORK OLD_PACKAGE NEW_PACKAGE PLAYWRIGHT CHROME
node benchmark/ssr-09-closure/custom-demo.mjs FRESH_DEMO_WORK OLD_PACKAGE NEW_PACKAGE PLAYWRIGHT CHROME
node benchmark/ssr-09-closure/watch.mjs WORK OLD_PACKAGE NEW_PACKAGE
```

The artifact pin continues to describe the actual copied source. Revisit when an approved renderer version changes the used closure or a real Docs adoption requires a new supported surface.
