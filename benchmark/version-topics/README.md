# Keep a renamed topic connected

The real Lume.js v2.2.1→v2.3.1 documentation move breaks source-filename version matching even though the same topics still exist.

## Pinned source evidence

The original Lume.js repository is MIT licensed ([v2.2.1 license](https://github.com/sathvikc/lume-js/blob/7bca6df078e5ee9c5aa72adf80ca2b9432dc4efa/LICENSE), identical license blob `7d55bc36fffc423bea7e4151dc15100386ec15e6` at both revisions). Git reports these actual source renames, with preserved topic/title:

| Topic | [v2.2.1](https://github.com/sathvikc/lume-js/tree/7bca6df078e5ee9c5aa72adf80ca2b9432dc4efa) | [v2.3.1](https://github.com/sathvikc/lume-js/tree/08d48288c76d80542be4195983814bf21cc4a5c7) | Rename similarity |
| --- | --- | --- | ---: |
| isReactive | [core/isReactive.md](https://github.com/sathvikc/lume-js/blob/7bca6df078e5ee9c5aa72adf80ca2b9432dc4efa/docs/api/core/isReactive.md) (`0c5bfb1`) | [addons/isReactive.md](https://github.com/sathvikc/lume-js/blob/08d48288c76d80542be4195983814bf21cc4a5c7/docs/api/addons/isReactive.md) (`4927bf4`) | 51% |
| withPlugins API | [core/plugins.md](https://github.com/sathvikc/lume-js/blob/7bca6df078e5ee9c5aa72adf80ca2b9432dc4efa/docs/api/core/plugins.md) (`a18f5d5`) | [addons/withPlugins.md](https://github.com/sathvikc/lume-js/blob/08d48288c76d80542be4195983814bf21cc4a5c7/docs/api/addons/withPlugins.md) (`602eaa7`) | 91% |

These are human-reviewed correspondences, not automatic similarity matching. The exact route lists in [groups.json](groups.json) cover the 10 isReactive pages and nine withPlugins pages in the frozen ten-version import. The v1.0.0 withPlugins topic is absent, so its introduction remains the honest destination.

## Reproduce

Use the actual pinned ten-version [Lume.js importer](../../examples/lume-js-docs/README.md#build), commit `d03d08b05336e83635b9eafefc8f39daddde182f`, at `/` and `/lume-js/`. Install packed 0.36.0 (commit `3961a1fd9c8c9655b8c06f3386ff727a96836afd`) and 0.37.0 separately.

```sh
PLAYWRIGHT_CORE=/abs/playwright-core/index.mjs CHROMIUM=/abs/chrome-headless-shell \
node benchmark/version-topics/verify.mjs \
  /abs/baseline/node_modules/lume-docs/src/cli.js \
  /abs/candidate/node_modules/lume-docs/src/cli.js \
  /abs/root-project /abs/subpath-project /tmp/version-topics.json

PLAYWRIGHT_CORE=/abs/playwright-core/index.mjs CHROMIUM=/abs/chrome-headless-shell \
node benchmark/version-topics/language-control.mjs \
  /abs/candidate/node_modules/lume-docs/src/cli.js /tmp/language-control.json
```

The first verifier uses temporary copies of the real imported sources, builds each installed package and compares all file hashes. It checks the exact changed file set and that removing version-picker markup leaves each changed page identical. The second is a synthetic companion control for simultaneous language and version relationships, filename reuse, missing pages and non-versioned collections; it runs the installed preview CLI. Neither modifies the original source or deploys a site.

## Observed results

Chrome for Testing headless shell 156.0.8078.4, JavaScript disabled, 320 CSS px, keyboard opened the native version disclosure and selected the target. The four real renamed-topic directions at each base all went to the wrong introduction before (0/8 matching topic arrivals); all eight arrived on the actual original topic after opting in. The genuine missing v1.0.0 withPlugins page continued to use its introduction before and after. Historical destinations retained noindex and no external requests occurred in these navigation checks.

The 19 mapped pages had ten actual version choices each, with all 380 choices checked at root and subpath (including self selection and the missing version label). All 456 generated files per base were byte-identical with the option omitted. Enabling the groups changed exactly 19 HTML files per base and only their version navigation markup; every route, redirect, source file and other output remained unchanged.

The synthetic installed preview control passed English and RTL Arabic renamed navigation, same-release language links, a missing topic, blocked unrelated reused filename, historical noindex and a non-versioned catalogue at both mounts. This is a bounded browser test, not automated semantic correspondence, comprehensive accessibility or physical-device certification. See [results](results.json).
