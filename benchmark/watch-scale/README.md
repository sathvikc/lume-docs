# Rebuild responsiveness on a large versioned site

A watched edit used to reparse the entire real ten-version Lume.js corpus. A narrow cache for sanitized plain Markdown reduces repeated parsing while retaining the full checked build and its atomic output replacement.

## Reproduce

Use the pinned ten-version [Lume.js importer](../../examples/lume-js-docs/README.md#build), source commit `d03d08b05336e83635b9eafefc8f39daddde182f`. Import the same original site at `/` and `/lume-js/`. Pack and install the baseline (0.35.1, commit `7ababdc4c145a9e4984ac18c2368febfd0468ecd`) and candidate (0.35.2) separately.

```sh
node benchmark/watch-scale/probe.mjs /abs/root-project /abs/subpath-project \
  /abs/candidate/node_modules/lume-docs/src/cli.js /tmp/candidate.json candidate
node benchmark/watch-scale/probe.mjs /abs/root-project /abs/subpath-project \
  /abs/baseline/node_modules/lume-docs/src/cli.js /tmp/baseline.json baseline
PLAYWRIGHT_CORE=/abs/playwright-core/index.mjs CHROMIUM=/abs/chrome-headless-shell \
node benchmark/watch-scale/browser.mjs /abs/root-project /abs/subpath-project \
  /abs/candidate/node_modules/lume-docs/src/cli.js /tmp/browser.json
```

The CLI probe copies all 403 actual Markdown pages into temporary projects. It opts into body search and adds a small configured stylesheet. It writes four distinct prose edits (the first two same-length), checks the installed server returns fresh page/index content without polluting an archived collection, and hashes every generated file at every tested successful state. A broken source link and a renamed real heading referenced by an unchanged FAQ page must both retain the last valid output. It checks repair, a configured stylesheet edit and config-change pause. The original sources remain unchanged. The browser probe runs separately so Chromium does not affect the paired CLI timing samples.

## Observed performance

Node 24.24.0, x86_64 Linux, one candidate-first and baseline-second run on the same machine; four successive actual saves at each base. An earlier exploratory baseline-first study without the stylesheet showed a similar direction; the table below uses only the final implementation and stronger paired controls. Timings include the watch detection interval and complete build, not parser-only timing.

| Deployment base | 0.35.1 median save to rebuild | 0.35.2 median | Reduction |
| --- | ---: | ---: | ---: |
| Root | 3,124 ms | 1,781 ms | 43.0% |
| /lume-js/ | 3,214 ms | 1,342 ms | 58.2% |

All four saves at each base were faster in this pair, and repair was faster (3,094 to 1,424 ms at root, 3,110 to 1,626 ms at the subpath). All 468 output files per base matched the baseline at the original/restored state, four edited states and stylesheet-changed state, using SHA-256 over the sorted file/hash manifest. Both invalid edits kept the last valid output.

RSS sampled from the actual CLI process after startup and each valid save was not uniformly lower: root startup 277,092 to 287,380 KiB, maximum sampled 432,136 to 428,636 KiB; subpath startup 293,012 to 294,296 KiB, maximum sampled 404,404 to 437,000 KiB. These are samples, not peak memory measurements. Startup also varies with environment and file cache; do not extrapolate either timing or memory to arbitrary projects.

The cache has a 512-entry and 24 MiB encoded-payload limit, not a bound on process RSS. It avoids evicting its entire hot set during long scans and prunes unused entries after successful builds. Documents with snippets or callouts use the normal path. Every build still reads source files, validates routes, headings, links and assets, rebuilds search and renders/stages the entire site. No persistent store, configuration setting or production script is introduced. See [results](results.json).

Separate Chrome for Testing headless shell 156.0.8078.4 foreground runs saw the valid edit in 1,872 ms at root and 2,921 ms at the subpath; repair in 1,338 and 1,896 ms. The open archived tab's article stayed unchanged, the current tab retained its query/fragment, search and no-JavaScript reading worked after manual refresh, and a failed build caused no reload. No external requests or page errors were observed. These two browser observations are not latency guarantees or background-tab benchmarks.

Ordinary installed check/build with the original unmodified importer config also retained all 456 output-file hashes at each base; the watch cache is not enabled there.
