# Copy exact rendered code: adoption proof

## Actual source pins

- [VitePress getting started](https://github.com/vuejs/vitepress/blob/82705dd4c47e349ca05fab497283b5fa618f43b7/docs/en/guide/getting-started.md), blob `baa26f2b7bccf8b6bc7191cc0b499dd1d4c1a328`, MIT license blob `93a897153237ffe428d1b9ad5660a22e9e0b9ca9` (Yuxi/Evan You 2019-present). Two actual package-manager commands including prompts.
- [Lume SSR stream inventory example](https://github.com/sathvikc/lume-ssr/blob/ac028583f51293715fc71945986de6df0c8540f2/docs/api-streams.md), blob `a762f1a61b3979b4dc1cace68c47bb57b0c671e5`, MIT license `f8e51e5afd2bddaefaf7a6101eacff9d4a20ac98` (Sathvik C). Full unchanged multiline JS code, also composed into a controlled local region snippet.

Fixture adds an inert synthetic code block with markup-looking text and trailing whitespace, actual alternate shell command in a native disclosure, inline code, author-written RTL labels, a no-code page and a trusted demo. The exact source examples and licenses go into a disposable consumer, not this repository. This is not a syntax highlighting or automatic command conversion feature.

## Replay

Install exact 0.32.3 (02114ee) and 0.33.1 tarballs separately. Use sandboxed Chrome for Testing headless shell 156.0.8078.4, SHA256 archive `c3e50596aef52c58f8fda3c6b3411c33d34c88b177b3ed1c2243359fd3b8ba20`, Playwright 1.64.1 (see [browser setup](rtl-versions/README.md)).

```sh
node examples/external-docs/verify-copy-code.mjs /path/to/vitepress /path/to/lume-ssr /path/to/old-consumer /path/to/chrome /path/to/playwright/index.mjs baseline
node examples/external-docs/verify-copy-code.mjs /path/to/vitepress /path/to/lume-ssr /path/to/new-consumer /path/to/chrome /path/to/playwright/index.mjs candidate
```

The verifier saves disabled output hashes in both consumers. Compare `disabled-root.json` and `disabled-project.json` by parsed object equality. It also checks the enabled build differs only on the four eligible reading pages and adds two local assets, not search, plain, disabled collection or demo pages.

## Observed

12 contexts per package: root/subpath, JS disabled/enabled, EN/RTL/disabled collection at 320px; safe heading mode at root and GitHub-compatible mode at subpath, including browser-global-shaped headings. Five exact code texts each, including linked region, long line, escaped markup, prompts, trailing whitespace and final newline. Baseline contains no buttons. Candidate adds five native controls only to eligible JS-enabled pages, four initially visible. Native Enter/Space/pointer activation preserves focus, exact payloads and visible status, fallback English language marks, no duplicate buttons on repeated script execution, no hidden code writes or stale/disconnected status updates. Insecure origin, absent API, blocked scripts and no-JS retain selectable code without controls. Print hides controls.

36 controlled write-only mock calls in the primary EN/RTL browser cases include successful exact text writes and failure/pending probes, plus two same-origin CSP mock writes. The isolated real browser attempted one write of a synthetic text probe only, returned rejection and displayed the appropriate failure label. No real clipboard contents read, no permissions granted or changed, no physical or user clipboard use. No real successful OS clipboard write or universal browser compatibility claim.

Disabled builds: 25 files per mount, all unchanged from baseline. Enabled builds: 27 files, two local assets; unchanged files include trusted demo CSP. No runtime dependency added. The established ten-version Lume.js 2.8 corpus builds 459 output files at each root/subpath, all 918 byte-identical with default disabled. Existing 1.0.0 missing-link exceptions unchanged. All 91 generator tests, own-site 17 pages/3 assets both bases, TypeScript 5.4.5/5.9.3 strict NodeNext/Bundler, existing config checks and new option/message fixtures pass. No screen-reader or WCAG claim.

## 0.33.1 visibility correction

Independent review reproduced a write of an opacity-hidden block on 0.33.0 when the browser lacked checkVisibility. The fallback has been removed. The [CSSOM View visibility algorithm](https://drafts.csswg.org/cssom-view/#dom-element-checkvisibility) checks layout boxes, ancestor opacity, visibility and skipped content, not arbitrary visual occlusion. Controls require that native check; manual selection remains the fallback. Both the native button and its code are checked again at activation and after asynchronous completion.

The installed 0.33.1 replay passed 46 additional visibility probes across both mounts: missing, throwing and false-returning API at initialization and after controls exist; zero opacity on the code and every ancestor; display, visibility, content-visibility and hidden on the pre; and a pending write while code, button or native details becomes hidden, or while the API becomes unavailable. No hidden-block write was recorded in the mock, no delayed success appeared after hiding, and restored availability allowed copying again. The isolated synthetic native clipboard write still failed with manual-selection feedback. These are Chromium measurements, not an arbitrary CSS hiding guarantee or a test on physical devices.
