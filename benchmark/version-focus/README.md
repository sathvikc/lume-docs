# Version picker keyboard focus
The open version list used to sit above page navigation. At 320 CSS px, it covered the middle of the keyboard focus outline on six navigation summaries on the real ten-version Lume.js site. Keeping the native disclosure in the layout resolves that overlap without JavaScript.

| Before (0.35.0) | After (0.35.1) |
| --- | --- |
| ![The open list obscures the Getting started focus outline](screenshots/baseline.png) | ![The open list is above the whole unobscured focus outline](screenshots/candidate.png) |

These are actual 320×760 Chromium captures after tabbing from the opened version list to Getting started. Before SHA-256 `cf5a5b3f1b821fb05e43368f13519ffba6b4e50d04758cf92d4450da80e5be8c`; after `d91adcaf0b4dbf8dba386c0e7969919392b448009e8846b10cccaa6c134ca114`.

## Reproduce
Use the pinned ten-version [Lume.js importer](../../examples/lume-js-docs/README.md#build) at commit `d03d08b05336e83635b9eafefc8f39daddde182f`. Import the same original site output twice, at `/` and `/lume-js/`. Install the two package archives separately.

```sh
PLAYWRIGHT_CORE=/abs/playwright-core/index.mjs CHROMIUM=/abs/chrome-headless-shell \
SCREENSHOTS=/existing/capture-directory node benchmark/version-focus/verify.mjs \
  /abs/baseline/node_modules/lume-docs/src/cli.js \
  /abs/candidate/node_modules/lume-docs/src/cli.js \
  /abs/root-project /abs/subpath-project /tmp/focus-results.json
```

The verifier calls the installed CLI, compares every generated file, serves the actual output over loopback, and tests keyboard focus at current and historical versions. Three hit-test points across each focused control detect the version list over it. It walks 10 version links and 16 subsequent controls, then uses Shift+Tab to return focus to the summary and Space to close it. Escape behavior is recorded; it did not close the native disclosure in the tested browser, and closing it isn't necessary to keep the page usable.

## Observed results
- Chrome for Testing headless shell 156.0.8078.4: 32 keyboard walks per version, 512 later focus positions. At 320 CSS px, 96 of 256 positions had the center covered before, zero after. At 1280 CSS px neither version had this overlap. Both themes, bases, current/historical pages and JS on/off were tested. All walks retained document width and reversed focus sequence.
- 456 generated files at each base: only `_lume/site.css` changed. No HTML, route, source or JavaScript changes.
- The existing pinned Rust Book [version verifier](../../examples/external-docs/rtl-versions/README.md) found 4 additional partially covered later controls before, zero after across eight English/Arabic, root/subpath, narrow/wide walks. All four 15-file builds changed only the default stylesheet; native version navigation and search clear/refocus retained their behavior.

See [results](results.json) for the measured per-walk counts. The check samples focus occlusion by the version list, not every pixel, every possible control or arbitrary themes. The 320 CSS pixel test is a narrow-layout/reflow check, not a physical device or browser-zoom certification. No screen-reader or full WCAG conformance claim.

The change follows the purpose of W3C's [focus-not-obscured guidance](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum) and [enhanced criterion](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-enhanced). Partial outline obstruction is not automatically a failure of the minimum criterion.
