# RTL version navigation: real browser reproduction

The original 0.27.0 dropdown used physical `right: 0` and the first-level group used `padding-left`. On a versioned Arabic site the menu extended outside the viewport, producing 110px of document horizontal overflow. 0.27.1 uses `inset-inline-end` and `padding-inline-start` instead.

These are actual 320×720 screenshots of the same generated synthetic long-code page, opened with the keyboard in Chrome for Testing. No mock imagery or editing.

| 0.27.0 | 0.27.1 |
| --- | --- |
| ![Before: clipped RTL menu and page](screenshots/baseline-rtl-320.png) | ![After: RTL menu fits viewport](screenshots/candidate-rtl-320.png) |

The screenshots have SHA-256 `f2291acb66ac32f2c96a9184bb89ea42e97f678d0124f3e2b32cd336a9061356` (before) and `4b9327c5be47bbeccf5e600b53d04364e29cd94ea71f07d8ba4631bd27601620` (after). The fixture and browser output are described in [the adoption report](../../../docs/design/ADOPTERS.md#0271-versioned-rtl-navigation-and-reflow).

## Reproduce using an installed browser

Run the script from the repository after `npm ci`. Set CLI paths to independently installed baseline and candidate packages. A static check works without a browser; to exercise actual DOM geometry and keyboard operation set `LUME_PLAYWRIGHT` to an installed Playwright ESM entry point and `LUME_CHROMIUM` to its compatible executable. No browser dependency is added to Lume Docs.

```sh
LUME_BASELINE_CLI=/absolute/old/node_modules/lume-docs/src/cli.js \
LUME_INSTALLED_CLI=/absolute/new/node_modules/lume-docs/src/cli.js \
LUME_PLAYWRIGHT=/absolute/tools/node_modules/playwright/index.mjs \
LUME_CHROMIUM=/absolute/chrome-headless-shell-linux64/chrome-headless-shell \
LUME_RTL_SCREENSHOTS=/absolute/existing/output-directory \
node examples/external-docs/verify-rtl-versions.mjs
```

`LUME_RTL_SOURCE` may point to a directory containing the previously pinned `ch01-02-hello-world.md`, `LICENSE-APACHE`, and `LICENSE-MIT` files. Otherwise the verifier downloads the exact public source files and checks their Git blob IDs. The fixture uses one source section under a new top-level heading in two independent synthetic version collections. Grouped navigation, the long line of code, and version labels are synthetic test content.

## Browser environment used for the recorded result

Playwright 1.64.1, official **Chrome for Testing headless shell 156.0.8078.4**, Linux x64. The system Chromium executable was absent, so the test used the official Google Chrome for Testing distribution directly in an isolated scratch directory (no system install). Google storage advertised the 125,797,539-byte object and its MD5 `743dac7baf99eaa72e221335ea966f07`. Download integrity was verified against that object checksum, byte count, and the following recorded SHA-256 from the verified archive. This is the exact browser version expected by Playwright 1.64.1.

```sh
mkdir -p browser-tools
cd browser-tools
curl --fail --location --silent --show-error \
  https://storage.googleapis.com/chrome-for-testing-public/156.0.8078.4/linux64/chrome-headless-shell-linux64.zip \
  -o chrome-headless-shell.zip
test "$(wc -c <chrome-headless-shell.zip)" = 125797539
echo '743dac7baf99eaa72e221335ea966f07  chrome-headless-shell.zip' | md5sum -c -
echo 'c3e50596aef52c58f8fda3c6b3411c33d34c88b177b3ed1c2243359fd3b8ba20  chrome-headless-shell.zip' | sha256sum -c -
unzip chrome-headless-shell.zip -d official
./official/chrome-headless-shell-linux64/chrome-headless-shell --version
```

Use a normal compatible Playwright launch; do not change machine security settings or assume a browser that is unavailable can be substituted. The recorded browser launched normally with the supplied binary. This setup also works for unrelated local HTML fixture screenshots if the same environment and compatible browser are available. It is not a claim about Safari/WebKit, physical devices, assistive-technology output or WCAG certification.
