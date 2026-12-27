# Keyboard focus in narrow Markdown tables

The [Lume SSR adoption report](https://github.com/sathvikc/lume-ssr/blob/4edd68ae8318ea5f7aadd71282c8e57c3b1afffd/site/ADOPTION-044.md) recorded two incomplete Axe color-contrast checks on clipped links. The separately installed Lume Docs 0.44.1 reproduced both at 320 CSS pixels. Tab reached all 23 links, but Chromium left the table at scroll offset zero. Twelve links had some text or focus outline clipped at the inline edge. In the Docs configuration reference, the only table link was also clipped.

Solid computed colors for the SSR links gave ratios of `7.102952645308493:1` (`#284eb3` on `#f9fafc`) and `8.991511680784816:1` (`#9dbaff` on `#141a2b`). Both clear the unrounded [4.5:1 minimum for normal text](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum). Each focused link was at least partly visible even in the baseline. That fits the specific visibility check in [Focus Not Obscured (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum). The page itself stayed within the viewport, and [Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow) permits data tables to scroll in their own container when they need a two-dimensional layout.

The 0.44.2 stylesheet lets body cells break long words when needed. Short tables need less horizontal space and more vertical space. Some individual words can split across lines. Headers keep their existing wrapping rules, and wide tables keep their existing scroll container. Applying the same rule to headers in the prototype squeezed the Node.js release schedules into 288 pixels and split more text. Scroll padding and margins alone left the focused SSR links clipped.

## Browser results

Headless Chromium 156.0.8078.79 on Linux, Playwright Core 1.61.1, Node 24.22.3 and npm 11.19.1. Native Tab advanced through every table link with page scripts disabled. The probe checks link fragment and outline bounds against the table viewport and tests native arrow scrolling on the first overflowing region of each kind. Only the scoped Axe scans enable page scripts and bypass CSP to inject the scanner.

| Pinned page at 320 CSS px | Clipped links, 0.44.1 → 0.44.2 | Largest table content width, 0.44.1 → 0.44.2 | Light / dark link contrast, both versions |
| --- | ---: | ---: | ---: |
| Lume SSR Examples | 12 of 23 → 0 of 23 | 317 → 288 px | 7.10 / 8.99 |
| Lume Docs configuration reference | 1 of 1 → 0 of 1 | 339 → 288 px | 6.42 / 11.31 |
| Node.js Release Working Group schedule | 0 of 36 → 0 of 36 | 629 → 568 px | 7.27 / 10.19 |

The table viewport was 288 pixels in all three cases. Tab still scrolled the Node.js tables automatically, by up to 280 pixels in 0.44.2. The right arrow scrolled the wide tables in LTR and the left arrow did so in RTL. LTR code also scrolled within RTL pages. The longest sampled code block was 864 pixels wide in a 286-pixel viewport in both versions.

The 64 cases cover the root at 320, 640 and 1280 CSS pixels in both schemes, plus the two schemes at 320 under the project mounts and in RTL under those mounts. Native Chromium page zoom at 200% and 400% on the root SSR page yielded viewport widths of 640 and 320 CSS pixels. At 400% the same 12 links clipped before the change and all 23 fit after it. A separate 320-pixel run omitted SSR's custom stylesheet in the disposable config and reproduced the same 12 → 0 result in both schemes with the built-in colors. Document horizontal overflow was zero throughout.

All six SSR Axe Core 4.11.1 scans scoped to the article's contrast rule reported zero violations. The same two selectors were incomplete in each baseline scan and resolved in each candidate scan. This scope covers the sampled layouts and solid colors in Chromium. Other engines, assistive technology and physical mobile devices were outside the run.

## Output and cost

With the same source for both builds, only `_lume/site.css` differed at each mount. All 36 SSR, 31 Docs and 7 Node.js files kept their paths. For each version and mount, all public output bytes also matched across static build, CLI preview, CLI serve and public `serve()` with one reading route selected for prerender. The 816 HTTP comparisons include reading pages, search pages where configured and public assets. Watched preview published a Markdown edit and its repair at each mount and served the matching stylesheet.

| Generated stylesheet | Raw bytes, 0.44.1 → 0.44.2 | gzip level 6 | Brotli quality 4 |
| --- | ---: | ---: | ---: |
| Lume SSR and Node.js | 7,326 → 7,426 | 2,429 → 2,471 | 2,418 → 2,463 |
| Lume Docs | 7,763 → 7,863 | 2,575 → 2,618 | 2,566 → 2,611 |

Reading-page HTML did not grow on the frozen inputs. The stylesheet stays in the same request, with zero reading-page scripts on these three routes. Compression sizes are computed on the generated CSS, excluding HTTP headers. The archive grew by 188 compressed bytes and 477 unpacked bytes, including the guide and release notes. Single build samples across the six mount/project pairs were 494–1,554 ms before and 414–1,506 ms after. Watch edit-to-response samples were 554–793 ms before and 538–1,064 ms after. These shared-host samples include startup or polling, and the direction varied by case.

## Reproduce

Use disposable directories. The script writes generated output and briefly edits a copied Markdown file to check watch. It restores the input after the check.

- Baseline and frozen own-site inputs are commit `639de2d164dd5ff66234db7290aeb2072e743baf`, tree `19183c23af0140fc5aa24791606fd133bb85cace`. Export the tree into an empty consumer with `git archive COMMIT | tar -x -C CONSUMER`.
- Export [Lume SSR](https://github.com/sathvikc/lume-ssr/tree/4edd68ae8318ea5f7aadd71282c8e57c3b1afffd) at commit `4edd68ae8318ea5f7aadd71282c8e57c3b1afffd`, tree `d0886bfab69cca32f5f20d9ec08131484672f8ed`. Run `node site/prepare.mjs` from the exported root and use its `site` directory as the consumer.
- Copy `README.md` and `CODENAMES.md` from [nodejs/Release](https://github.com/nodejs/Release/tree/3639df4f7ebaf5084b5b2a64cdb5968d70be050a), commit `3639df4f7ebaf5084b5b2a64cdb5968d70be050a`, tree `1bae68a24de78d867dc25f1624f837aaf8f53c61`, into the Node consumer's `docs/`. The blobs are `246e013fb25bcd28802acfbaae1d6b9f9d44a9fd` and `0b46ab6965fc11b9aa8b8990d0ce9f53e581da4c`.

Run `npm pack --ignore-scripts` separately on the baseline and 0.44.2 checkouts. Install each tarball with `npm install --ignore-scripts --prefix DIRECTORY ARCHIVE` in a separate empty directory. Archive SHA-256 values are `9d946ae8f75caf8f7e7c6ef0ff889e964ef499e2a0931f6accc548ba6a511490` (baseline) and `1f972c5f68ed35b9fda0db1dab817c285a86acdaa6b5abec75af0233a56764bf` (0.44.2). Create a `node_modules` symlink in the disposable own-site consumer pointing to either installation's `node_modules`. The verifier switches that symlink for each build.

Give the Node consumer this `original.config.mjs` so the original Markdown and its JSON link can remain as authored.

```js
export default {
  title: 'Node.js Release',
  base: process.env.LUME_DOCS_BASE ?? '/',
  headingIds: 'github',
  githubSource: {
    repository: 'nodejs/Release',
    commit: '3639df4f7ebaf5084b5b2a64cdb5968d70be050a',
    externalFiles: ['schedule.json']
  }
};
```

In the Docs and SSR copies rename `lume.config.mjs` to `original.config.mjs`. In each consumer add this `lume.config.mjs`. The RTL run changes the reading direction while keeping the same source text.

```js
import config from './original.config.mjs';
export default { ...config, ...(process.env.LUME_PROBE_RTL ? { dir: 'rtl' } : {}) };
```

Set absolute paths for `LUME_BASELINE_MODULES` and `LUME_CANDIDATE_MODULES` to the two install directories' `node_modules`, `LUME_PLAYWRIGHT` to Playwright Core's `index.mjs`, and `LUME_CHROMIUM` to Chromium. Install Playwright and optionally Axe Core in a separate tools directory. Set `LUME_AXE` to `axe.min.js`, `LUME_CAPTURES` to an existing directory for optional PNGs, and `LUME_ZOOM_PROFILES` to an existing scratch directory for the native SSR zoom checks. Point `verify` to [verify.mjs](verify.mjs) in this directory.

```sh
# From the exported Docs consumer
node "$verify" own / reference/ content/reference.md
node "$verify" own /lume-docs/ reference/ content/reference.md
node "$verify" own /lume-docs/ reference/ '' rtl

# From the exported SSR consumer's site directory
node "$verify" ssr / examples/ generated-content/examples.md
node "$verify" ssr /lume-ssr/ examples/ generated-content/examples.md
node "$verify" ssr /lume-ssr/ examples/ '' rtl

# From the Node.js consumer
node "$verify" node / '' docs/README.md
node "$verify" node /node-release/ '' docs/README.md
node "$verify" node /node-release/ '' '' rtl
```

For the SSR built-in color check, replace the SSR copy's wrapper with `const { css, ...theme } = config.theme; export default { ...config, theme };` after its import, then rerun the `/lume-ssr/` LTR command.
