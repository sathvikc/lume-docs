# Mobile reflow and accessibility smoke

The own site's author-defined alignment allowed intrinsic-width content to push its narrow layout outside the viewport. The fix bounds each stacked region while preserving scrollable code and tables. These are unedited 320×760 browser viewport captures of the same generated Reference page.

| 0.27.1 | 0.27.2 |
| --- | --- |
| ![Before: reference page extends past the viewport](screenshots/own-reference-before.png) | ![After: reference page reflows in the viewport](screenshots/own-reference-after.png) |

SHA-256: before `b46d501acbecaf93d24b65619de4e3da93aa664d7785cfbaa733fdc5856e8fbf`, after `af1c8d37b6db96343c73a2f48b49cc5cc1fcb9a88ad0d58da641601de76a5fad`.

## Reproduce

Use the [pinned browser setup](../rtl-versions/README.md#browser-environment-used-for-the-recorded-result) (Chrome for Testing headless shell 156.0.8078.4, Playwright 1.64.1). Install baseline and candidate package archives independently, and run from the source checkout. The audit uses its actual installed build/check/preview CLI on loopback, not a mock DOM.

Download official [axe-core 4.14.1](https://github.com/dequelabs/axe-core) from the npm registry to a separate scratch directory. Verify its published SHA-512 integrity before extraction:

```sh
curl -fsSL https://registry.npmjs.org/axe-core/-/axe-core-4.14.1.tgz -o axe-core.tgz
test "$(openssl dgst -sha512 -binary axe-core.tgz | openssl base64 -A)" = 'FHfa+lmNjQZfJz1q8wKqIDwC6DExcHt/pkjNQb09a3NPjCKg2rhu5qb2S4r76ASyFNNtuFooJpZe37OgudVGtQ=='
tar -xzf axe-core.tgz package/axe.min.js
echo '29348999450cdf2849a8e70b7912fc2da85a849da39c0d0d5394f51d4a9ed95c  package/axe.min.js' | sha256sum -c -
```

```sh
LUME_INSTALLED_CLI=/abs/new/node_modules/lume-docs/src/cli.js \
LUME_PLAYWRIGHT=/abs/tools/node_modules/playwright/index.mjs \
LUME_CHROMIUM=/abs/chrome-headless-shell-linux64/chrome-headless-shell \
LUME_AXE=/abs/package/axe.min.js \
LUME_A11Y_EXTERNAL=1 LUME_A11Y_MANUAL=1 \
node examples/external-docs/verify-accessibility-browser.mjs
```

For the baseline, point to the old CLI and omit `LUME_A11Y_MANUAL=1` (it asserts the correction). Set `LUME_A11Y_SCREENSHOTS` to an existing directory if desired. To match the historical own-site byte comparison, use the original own content/theme/config from commit `4f3298e9fe507486d8da382b5fa39c81ab1e68fb` in both builds. The script prints scan details and a summary in JSON lines, including incomplete findings. The audit tool is injected only into the test browser; neither axe nor Playwright ships with Lume Docs.

## External fixture

The verifier reads exact public, dual MIT/Apache-2.0 source and license files:

- [English Rust Book](https://github.com/rust-lang/book/blob/0dc9b6b273e51160f839868c1b8287a4e4221cec/src/ch01-02-hello-world.md), chapter blob `a70b2db6d39201822c1e77379dca127d19e446d2`.
- [Arabic Rust Book](https://github.com/Khaled-Ghallab/book-rust-ar/blob/f01222ab7c286f478053bd39b762f3c8603e85f3/src/ch01-02-hello-world.md), chapter blob `219bcefab3ba95fb6f5ea5d9dec73ef5409a8445`.

The script checks both license blobs: MIT `25597d5838fa4cd7ff5c3c2bb1d1b4c3731eda7f`, Apache `38634daab005dcffd47d8a68bd958c809fe2b59a`. It takes the project directory setup excerpt from each (two original code blocks each), changes the heading level and adds attribution. The long-code/table page and partial Arabic interface dictionary are synthetic test inputs, not upstream content. Set `LUME_A11Y_SOURCE` to a local directory containing `en/` and `ar/` with the named chapter and license files, or allow the script to fetch the exact pinned files.

## Findings and limits

104 scans per version: 56 own-site and 48 external, at root and `/project/`, 320 and 1280 CSS px, in both themes. Neither version reported WCAG-tagged automated violations. The real reflow fault affected 24 cases before, none after. Candidate manual checks covered keyboard scrolling of 40 code/table regions, skip link, counter and search; sampled computed contrast was at least 5.86:1. Twenty candidate scans retain incomplete color-contrast findings. See the [adoption summary](../../../docs/design/ADOPTERS.md#0272-mobile-reflow-with-a-custom-theme) for parity and test results. Automation complements manual testing; it does not establish WCAG compliance, WebKit, physical-device or screen-reader behavior.

### Repeat on 0.35.1
The same 104-scan audit returned zero automatic violations and zero document overflow on 0.35.0 and 0.35.1. All 20 contrast-incomplete cases remain marked incomplete. Add `LUME_A11Y_RESOLVE_CONTRAST=1` to independently inspect solid computed foreground/background colors for the reported table-cell selectors. The candidate resolved all 152 target occurrences (184 measured text-bearing elements, minimum 12.23:1). It leaves unsupported color/background or target patterns unresolved rather than certifying them. The manual scan still measures only the selected rendered colors, not arbitrary themes or full page accessibility.
