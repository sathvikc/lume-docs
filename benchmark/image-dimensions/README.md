# Delayed local images in Lume Docs 0.44.2

## What the installed generator does

Markdown images go through remark and the ordinary HTML sanitizer. Lume Docs resolves each image against the collection's allowed local assets and rewrites the URL for the configured base. The image node keeps its alternative text and optional title. Asset inventory records a path and route, and emission copies the file bytes. Neither stage records decoded dimensions. The frontmatter schema has no image sizing fields. External image URLs are rejected, and arbitrary raw HTML, including authored `<img width height>`, is outside the Markdown contract. Theme logos and favicons use a separate content-addressed theme path. The historical paired-logo work tells authors to match proportions, and the diagram workflow added a print-only CSS recipe. Searching the available Git refs found no shipped automatic Markdown image dimensions. [Image resolution and output](../../src/index.js) · [Allowed assets](../../src/source-files.js) · [Diagram and print workflow](../../content/guide/theme.md#print-a-documentation-page) · [Paired-logo decision](https://github.com/sathvikc/lume-docs/commit/f0f5a0e)

The default stylesheet caps image width at 100% and uses automatic height. The HTML standard maps `width` and `height` on images to dimension hints and a preferred aspect ratio of the form `auto W / H`. This can reserve space as the document is laid out. Once the browser knows the intrinsic ratio, `auto` lets it take over. The explicit width hint can still affect the rendered box when the supplied dimensions describe different geometry from the decoded image. Trusted CSS can supply the same ratio and an explicit width for individual images. The documented `@media print` rule has no screen effect. [HTML Standard](https://html.spec.whatwg.org/multipage/rendering.html#attributes-for-embedded-content-and-images) · [web.dev Optimize Cumulative Layout Shift](https://web.dev/articles/optimize-cls#images-without-dimensions)

## Browser findings

The installed package reproduced meaningful shifts on both pages. In the 320 px section trials, visible text moved as far as 451 CSS px on Copilot and 498 px on SSR at the root. Exact native dimensions and the equivalent per-image author CSS brought both scores to zero. The documented print recipe left screen geometry unchanged; its scores varied with the frames in which individual images arrived.

| Pinned page and starting position | Default median at root | Default median at /project/ | Exact author CSS or attributes at either mount |
| --- | ---: | ---: | ---: |
| Copilot, 320 px, screenshot section | 0.573 | 0.573 | 0 |
| SSR, 320 px, gallery section | 0.350 | 0.336 | 0 |
| Copilot, 1280 px, top | 0.059 | 0.059 | 0 |
| SSR, 1280 px, top | 0.274 | 0.274 | 0 |

Across 240 scored trials and six script-disabled RTL geometry controls, exact sizing kept loaded text and table rectangles equal to their baseline counterparts. Image rectangles differed by at most 0.032 CSS px on screen and in the print-media samples. Alternative text matched. The RTL controls had zero page overflow, and the measured text movement went from 451 px and 498 px to zero. The secondary PNG-only diagnostic left the 0.059 desktop top shift unchanged on Copilot because the first image is an unsized GIF.

The before/after readings used cold pages with the same local image files held at the server. The section case scrolls to the first screenshot section before release. The scores are native Chromium session-window observations for this delay and position. They do not estimate what visitors experience in the field.

For an individual known image, use a custom theme stylesheet with the image's display width and ratio. The existing theme caps the width at the article width. The test CSS used one rule per image, as in this rule for the pinned Copilot dashboard.

```css
article img[src$="/assets/screenshots/dashboard.png"] {
  width: 2930px;
  height: auto;
  aspect-ratio: auto 2930 / 1722;
}
```

## Corpus and controls

The original Markdown and raster bytes were extracted by Git object ID from [Copilot Cost Analyzer](https://github.com/sathvikc/copilot-cost-analyzer/tree/1a5ca8d024fe32b2098083c2f29260f34a2a287f) and the [Lume SSR screenshot gallery](https://github.com/sathvikc/lume-ssr/tree/a1cd2e0e1a56dcaaac46d28417ca92f93229f907/examples/screenshots). The package drops the Copilot README's raw-HTML logo. The six Markdown images, including the animated GIF, remain. All eight SSR images remain, including two pairs in GFM tables. Omitted source files receive ordinary pinned GitHub links through the existing configuration. The exact source blob IDs and file hashes are in [sources.json](sources.json).

The five tested Copilot PNGs all contain `eXIf` and `pHYs`. The eight gallery PNGs contain only `IHDR`, `IDAT` and `IEND`. The nominal width and height in `IHDR` describe the encoded pixel grid. PNG also defines animation and EXIF metadata, and permits different decoder treatment of non-square pixels. For example, Chromium decoded the 160 × 80 orientation-6 PNG as 80 × 160. Giving it the nominal 160 × 80 HTML attributes created a 160 × 80 placeholder and a 160 × 320 decoded box, versus the unsized image's 80 × 160 decoded box. Chromium ignored the non-square-pixel hint for the control and used the canvas size for the one-frame APNG. These outcomes cover one engine. [PNG Third Edition](https://www.w3.org/TR/png/)

A valid chunk envelope and valid CRCs can enclose invalid image data. Chromium reported a natural size even for the wrong-compressed-data and truncated controls. It rejected the extreme-width and wrong-signature controls. Passing `img.decode()` in this browser is therefore insufficient evidence that a file is valid PNG. An explicit 120 × 90 CSS crop with `object-fit: cover` kept its geometry when dimensions were present in the ordinary-image control. [Browser controls and ordered chunk inventory](controls.json)

## Decision and cost

Keep automatic sizing out of 0.44.2. The browser experiment establishes the benefit when display dimensions are known. The current asset metadata cannot supply them. A strict PNG subset could cover the eight clean gallery PNGs, but would skip all five Copilot PNGs if it excluded EXIF, and leave the lead GIF unsized. Expanding the subset requires evidence that the generator can safely establish display geometry and handle damaged inputs within its build limits. The successful author CSS makes sizing available to authors who know the dimensions.

| Page and mount | Native attribute HTML bytes added, raw / gzip / Brotli | Measured gzip response body bytes added, native / author CSS |
| --- | ---: | ---: |
| Copilot at root | 161 / 58 / 49 | 58 / 296 |
| Copilot at /project/ | 161 / 59 / 22 | 59 / 295 |
| SSR at root | 200 / 50 / 33 | 50 / 313 |
| SSR at /project/ | 200 / 48 / 36 | 48 / 312 |

The author CSS added one stylesheet response. The native attribute diagnostic reused the built page with an in-memory HTML edit and added no request. Raster payloads were identical across modes, 12,477,681 bytes for Copilot and 249,479 for SSR. Response body measurements exclude HTTP headers. Gzip uses level 6 and Brotli uses quality 4. Default CLI builds sampled 368–2,584 ms and the exact-size CSS builds sampled 348–657 ms. These shared-host wall times include process startup and varied in both directions across paired cases. No inference implementation was timed, and no speed improvement follows from these samples.

The installed CLI and public prerender API matched 44 static files across the four site and mount combinations. That is 264 GET and HEAD responses across preview, request-time serve and prerender. Watched preview published a replacement image, served the same last-good page and image while a broken Markdown image link prevented rebuilding, then restored the pinned bytes. All 136 repository tests passed, and the own-site check and build passed at both configured bases. The packaged archive was byte-identical after adding the source-only evidence. [Delivery receipts](entrypoints.json) · [Tests](tests.txt) · [Own-site commands](self-site.txt)

The two compressed browser receipts retain the measurements before summarization. The first run finished Copilot, then stopped at the gallery when Chromium queued two of its eight images behind six open HTTP/1.1 connections. The gallery was rerun with the gate allowing queued requests. Every gallery response was still held until the release point and all eight loaded in every scored run. The summary uses the 123 completed trials for each page and excludes the aborted gallery preparation from the first run. [Copilot receipts](cost-receipts.json.gz) · [SSR receipts](ssr-receipts.json.gz)

## Reproduce

Use Node 24 and npm 11, Chromium, and an independently installed Playwright Core. The receipts use Node 24.22.3, npm 11.19.1, Debian Chromium 156.0.8078.79 and Playwright Core 1.62.1. Tests serve only loopback HTTP. The browser server holds the actual raster responses until after the first geometry sample. The browser uses its regular layout and image decoder. The diagnostic adds only HTML attributes to the generated reading page and takes its values from that browser's decoded images.

The exact packed Lume Docs baseline is commit `b2dc39b4df8a004d34ec965077cfb0ed1e2a8cf7`, tree `86a6735c4d5aa6a162c99a4eed88c471b90170ac`. The SHA-256 of the installed archive was `1f972c5f68ed35b9fda0db1dab817c285a86acdaa6b5abec75af0233a56764bf`. The install lock SHA-256 was `1ae876f3545f69d40dea9c5f2c3d3b8165e75a1dd1a60ae4032a3accd94458fb`. Build and install the archive in disposable directories, with `probe` pointing to this benchmark directory and `baseline`, `cost`, and `ssr` to local Git checkouts.

```sh
npm pack --ignore-scripts --pack-destination "$scratch" "$baseline"
npm install --ignore-scripts --prefix "$scratch/installed" "$scratch/lume-docs-0.44.2.tgz"
export LUME_PLAYWRIGHT=/absolute/path/to/playwright-core/index.mjs
export LUME_CHROMIUM=/absolute/path/to/chromium
node "$probe/stage.mjs" "$scratch/browser" "$scratch/installed" "$cost" "$ssr"
node "$probe/probe.mjs" "$scratch/browser" "$scratch/installed"
node "$probe/summarize.mjs" "$scratch/browser/receipts.json"
node "$probe/controls.mjs" "$scratch/browser"
node "$probe/stage.mjs" "$scratch/delivery" "$scratch/installed" "$cost" "$ssr"
node "$probe/entrypoints.mjs" "$scratch/delivery" "$scratch/installed"
```

Keep the browser and delivery directories separate. The watched-preview test temporarily replaces a copied PNG with another pinned PNG and briefly introduces a broken image link in its copied Markdown. It restores the source files. Disabled-script RTL cases record geometry without in-page Layout Instability callbacks. Print measurements are Chromium print-media geometry after the images load, without paginated PDF production, physical printers or other browsers. [Frozen method](method.md)
