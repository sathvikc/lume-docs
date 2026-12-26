# Watched-preview automatic refresh

Protocol: test the actual installed CLI with a real pinned documentation site,
not an in-process browser simulation. The 0.33.1 baseline is the control.
A normal watched page should display a valid edit within 5 seconds of a small
site's source write in foreground Chromium at both root and project bases,
without manual navigation. Reject an implementation that reloads on failed
builds, replaces last-good content, misses a corrected or repeated change,
or leaves an ordinary open reading tab stale. Test simultaneous tabs, hash
and query URLs, successful addition/deletion, cross-version navigation,
and a manually refreshed JS-disabled context.

The browser may naturally reset focus/scroll on a full reload; do not inject
focus management or claim hot module replacement. A locked build must not
announce success until it commits. Configuration changes still require
restart. Search, redirect, trusted-demo and 404 documents retain their
restrictive CSP and are manually refreshed. No new data endpoint, script
asset, network destination, dependency, output file or production HTML
changes. Verify ordinary preview serves exact disk bytes, generated files
are identical to the baseline for equivalent source and config, and invalid
host/method/path/unowned output cannot return a development revision.

## Evidence and reproduction

Official [Starlight](https://starlight.astro.build/getting-started/),
[VitePress](https://vitepress.dev/guide/getting-started) and
[MkDocs](https://www.mkdocs.org/getting-started/) document browser updating
during local authoring. They establish the workflow expectation; this
experiment does not compare their performance or claim HMR parity.

Use the existing SSR site at commit
`4a1ba45bad48ca07f1ddae4762004778d3ffd828` (0.6.0).
Prepare it first with `node site/prepare.mjs` in that separate checkout.
The probe copies the prepared site's real source, config and theme into
temporary directories and edits only those copies. Pack and install Lume
Docs baseline `056b79bd23125ad95450764687a3ca100e32705a` (0.33.1)
and the candidate into separate consumers, then run:

```sh
PLAYWRIGHT_CORE=/absolute/path/to/playwright-core/index.mjs \
CHROMIUM=/absolute/path/to/chromium \
node benchmark/watch-refresh/probe.mjs \
  /absolute/path/to/pinned-ssr \
  /absolute/path/to/baseline/node_modules/lume-docs/src/cli.js \
  /absolute/path/to/candidate/node_modules/lume-docs/src/cli.js
```

The 0.33.1 installed runtime used in the initial run was byte-identical
to the pinned baseline's `src/`; no later runtime changes occurred in
the release-promotion recipe. With Chromium headless 156.0.8078.4,
the baseline remained stale for 1.8 seconds **after** successful rebuild
at each base, and displayed the change on manual reload. Candidate
foreground edit-to-visible samples (including detection and build):

| Deployment base | Valid edit | Repair after invalid edit |
| --- | ---: | ---: |
| Root | 2,066 ms | 917 ms |
| /lume-ssr/ | 1,378 ms | 1,344 ms |

Two open tabs, stable query/fragment URLs, repeated saves and no-JS/manual
refresh all passed. The failed edit triggered zero reloads, and generated
output stayed byte-identical to its last valid state. The strict search
page never polled. No out-of-origin requests or browser page errors were
observed. Ordinary preview returned exact on-disk bytes with no revision
header. All 31 original SSR output files matched the baseline before the
edit and after restoring it at each base. Separate version-collection
controls verified new-page navigation, completed deletion to the generated
404, archived picker fallback and manual recovery on the strict 404.

These are two local observations on a 15-page site, not latency guarantees
or evidence for a 406-page site, network host, background-tab timer or
physical browser. Full reload intentionally does not preserve component
state or implement a custom focus/scroll policy.

Compatibility check: the unchanged historical Lume.js corpus (403 source
pages, 406 rendered pages, 46 pre-existing redirects) produced 459
byte-identical output files with baseline and candidate at each of root
and `/lume-js/`. No refresh script or extra asset was emitted. The full
suite passed 93/93 tests, including output-lock retry, invalid content,
unsafe paths and strict-policy response preservation.

## Independent-review race regression

The intermediate 0.34.0 commit
`080e5f61c2dbf12c6ffb583d14e4437f24fa0ea0` stranded a reading tab if a
successful first-build HEAD response arrived during the second build's
actual output-directory rename gap. The second build was valid, not a
page deletion. The following test holds the first successful revision
response until that gap. A timing-only Node preload delays the **real**
first rename by 1.8 seconds after it succeeds; no response, file bytes,
destination or IO result is mocked. The separate CLI-build variant starts
its own real build and briefly pauses after acquiring the existing lock
so the edit and gap are reproducible.

```sh
PLAYWRIGHT_CORE=/absolute/path/to/playwright-core/index.mjs \
CHROMIUM=/absolute/path/to/chromium \
node benchmark/watch-refresh/swap-probe.mjs \
  /absolute/path/to/intermediate/node_modules/lume-docs/src/cli.js control

PLAYWRIGHT_CORE=/absolute/path/to/playwright-core/index.mjs \
CHROMIUM=/absolute/path/to/chromium \
node benchmark/watch-refresh/swap-probe.mjs \
  /absolute/path/to/corrected/node_modules/lume-docs/src/cli.js candidate
```

Both root control variants reproduced the false 404, no reload helper
and manual recovery. The corrected package passed all four real-gap
cases:

| Base | Builder | Latest content visible after held HEAD release |
| --- | --- | ---: |
| Root | Watch | 1,891 ms |
| Root | Separate CLI | 1,850 ms |
| /pkg/ | Watch | 1,854 ms |
| /pkg/ | Separate CLI | 1,864 ms |

The browser's GET occurred while the output directory was genuinely
absent in each case. The latest content and helper remained in the tab.
Subsequent intentionally invalid builds caused zero reloads. Actual page
deletion still lands on a strict script-free 404; restoration requires
manual refresh there. No external requests or browser page errors were
observed.

The correction retries a missing or changed generation under the existing
build lock for up to five seconds, and checks owned directory/marker
identity around file reads. Stable existing pages are available even
while a build prepares. The opaque, session-salted generation also
updates for an independent successful build; restoring the original
directory/marker after a failed rename keeps its original revision. A
prolonged unavailable output yields a strict 503 with manual recovery,
not an invented page or pollable production error. These are controlled
cooperative filesystem and local browser tests, not a hostile-filesystem
sandbox or an absolute latency guarantee. The historical 406-page Lume.js
fixture produced all 459 output-file hashes unchanged per base against
the intermediate package. The final correction also passed all 96 tests.
