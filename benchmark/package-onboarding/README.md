# Build documentation for an existing package

This dry-run uses [Copilot Cost Analyzer](https://github.com/sathvikc/copilot-cost-analyzer/tree/1a5ca8d024fe32b2098083c2f29260f34a2a287f), a public MIT-licensed VS Code extension at version 0.9.0. Its real README and changelog already contain headings, tables, code, screenshots and links. It has no documentation folder. The test uses the source at that exact commit; it does not redistribute the source or images here or change the extension. Preserve the applicable license and attribution when publishing adapted content.

## What actually went wrong

`init` safely added two files to a disposable copy of the existing repository; all 82 original tracked files were unchanged. Running it again refused to overwrite the config. Prefer a separate documentation project to avoid mixing build systems and accidentally publishing unrelated package files.

1. Copy the README, changelog and referenced assets into the new docs source folder, preserving relative paths; remove the exact generated welcome placeholder if the README is the homepage.
2. Run `inspect docs --json`. With 0.44.0 it identifies the raw HTML logo at line 3 but misses the conventional `[MIT](LICENSE)` link at line 362. `check --all-links` then fails because the license is not a selected page or asset. With 0.44.1, inspection also reports the missing file-like target in advance. It remains an advisory source check, not a build error; it cannot know configured mappings or aliases. An apparent matching Markdown page or directory is not a new warning.
3. Change the HTML logo to a normal Markdown image. The original HTML logo was absent in the browser; the author-reviewed Markdown alternative restores it including its alt text. It does not preserve the original HTML width/alignment, and this is not a general HTML importer.
4. Explicitly map `LICENSE` with `githubSource.externalFiles` and the immutable source commit. Build and check then succeed. The link points to the original pinned GitHub file, not to an unsupported local asset or to the hypothetical site origin.
5. Choose whether to keep the large demonstration GIF inline or link to it. The linked version keeps the same downloadable GIF but avoids its automatic reading-page transfer. This is an author choice, not an automatic optimization or a requirement of Lume Docs.
6. Set the deployment base, then build and copy the public artifacts to a static host. The dry-run uses a loopback mock static host, not an actual hosted service. The `dist-docs` internal ownership marker is not public content; `.nojekyll` remains in the artifact. The correct project-base directory layout is tested locally, not deployed.

The separate-site pattern is also familiar from the official [VitePress getting-started guide](https://vitepress.dev/guide/getting-started.html) and [Starlight getting-started guide](https://starlight.astro.build/getting-started/). The [GitHub Pages creation guide](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site) describes its entry-file requirement. These are workflow references, not measured competitor comparisons or provider certification.

## Results

Node 24.24.0; Chrome 156.0.8078.4. Installed packed 0.44.0 and 0.44.1 each contain 117 files. Only `src/inspect.js`, `package.json` and three documentation files differ; no renderer or client assets changed. Tarballs: 292,420 and 293,097 bytes. All 136 tests passed.

| Reading page | observed image response bodies | logo present |
| --- | ---: | --- |
| Unadapted | 12,477,681 B | No |
| Markdown logo, inline GIF | 12,488,785 B | Yes |
| Markdown logo, linked GIF | 2,341,095 B | Yes |

The author-linked GIF reduces cold observed image body bytes by 10,147,690 (81.3%) compared with the inline adapted page; it adds a click and intentionally changes the reading experience. These are actual response-body sizes, not compressed transfer totals. The entire generated site remains about 12.59 MB because the same GIF is still available. No claim that 0.44.1 itself makes the site smaller or faster.

- Root `/` and project base `/copilot-cost-analyzer/`, both adapted variants: all 20 generated files per site byte-identical between old and new package (80 paired file comparisons). All 18 non-dot output files per delivered configuration returned byte-exact GET bodies and matching bodyless HEAD lengths/status from the copied static artifact and actual local `serve` with homepage prerender. Unknown routes and outside-project mount return 404.
- Six delivered configurations × four browser contexts (320/1280 width, JS enabled/disabled): 24 passes. No page errors or external requests. Reading pages contain no script, all expected raster images load, visible widths do not overflow, heading IDs/text and code text hashes match, canonical and pinned license links match, and the linked GIF can be opened. Tab activates the native skip link, then fragment navigation followed by Tab enters main content (main itself is not focusable). The first exploratory harness wrongly required direct main focus and timed out; the actual native keyboard sequence is tested. Search keyboard result and Back restore the entered query with JS; JS-off uses the full native index. This is not an accessibility certification or browser-family/physical-device coverage.
- Actual installed preview `--watch`: root and subpath valid edits updated reading page and search; invalid missing link retained last-good output; the original 20 files returned byte-exact on restore. Two single edit-to-log observations: 719 and 566 ms; no performance comparison.
- Actual own-site current content, same input for both packages: 32 generated files per base byte-identical (64 pairs). Installed `serve` and selected prerender GET/HEAD for 30 public files per mode/package/base, 16 browser reading/demo contexts JS±, no default browser JS. Recorded build/check/request timing is a one-off diagnostic, not a speed result. This is a targeted adoption/own-site regression, not a replay of every earlier historical corpus.

Independent replay found a timing race between pressing Enter on the native skip link and reading the URL hash. The probe now waits for `#content` before checking that exact hash and the next Tab inside main. The independent corrected replay passed all 24 adopter browser contexts, 216 GET/HEAD resource pairs across static and request-time delivery, 80 paired output files and both preview-watch cases. The original receipts remain unchanged. A subsequent local replay started but the execution host disconnected before a complete receipt could be recovered; no second complete raw receipt is claimed.

## Reproduce

Create a temporary source checkout at the exact commit above. Pack versions 0.44.0 and 0.44.1 in separate checkouts (`npm ci; npm pack --ignore-scripts`); install each tarball into a fresh temporary npm project; pass its installed `node_modules/lume-docs` directory. Use a local Playwright installation and Chromium executable. The proof writes only into a new disposable folder:

```sh
node benchmark/package-onboarding/probe.mjs SOURCE EMPTY_WORK OLD_PKG NEW_PKG PLAYWRIGHT_INDEX_MJS CHROME
node benchmark/package-onboarding/watch.mjs EMPTY_WORK NEW_PKG
node benchmark/ssr-09-closure/own.mjs . EMPTY_OWN_WORK OLD_PKG NEW_PKG PLAYWRIGHT_INDEX_MJS CHROME
```

`prepare.mjs` verifies the exact source blobs before copying anything. `delivery.json`, `watch.json`, `own.json`, `inspect-before.json`, `inspect-after.json` and `summary.json` record the observations. The reused own-site benchmark names the two package arms `baseline` and `closure`; here those labels mean old and new installed versions, not a changed SSR closure. Source and generated sites stay local. No publish, tag or remote deployment was performed.
