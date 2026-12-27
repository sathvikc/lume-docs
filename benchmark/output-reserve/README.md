# Indexed output collision checks

The previous registry copied every reserved name into an array and scanned for a case-folded exact or slash-boundary prefix match. This introduces quadratic work as the file count grows. Two Sets now record accepted files and their ancestor directories. A new reservation rejects an existing file, an already-needed directory, or a file at any ancestor; it checks all ancestors before inserting anything. It uses the same `toLowerCase()` and error string. No URL/input validation, rendered bytes, build transaction, dependency, public API or browser code changes.

## Measured full workloads

The [predeclared protocol](protocol.md) gates this change on the large asset-heavy scenario without overstating document scalability. The real corpus is the exact [Lume.js v2.8.0 released-source importer](../../examples/lume-js-docs/README.md#separate-released-site-smoke-test-v280), MIT source at `d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd`, ten pinned versions, 403 original source docs plus three generated reading pages. Source and generated sites stay disposable; no upstream prose is included here. Three existing historical unavailable links remain identical. The separate synthetic scenario is one ordinary Markdown reading page with distinct small local TXT files in folders of 50, not thousands of reading pages. Neither workload is tuned to a specific project's runtime.

Node 24.24.0, Linux, one warmup pair then three measured alternating pairs per case and command, new process each observation, same input project and existing owned output for each timed build. See [all samples](full.json), including stderr, CPU user/system and Linux child maximum RSS (`resource.getrusage`, KiB). Time is wall milliseconds and includes full CLI work. CPU medians below are per-observation user+system, not sums of separate medians. Shared host without exclusivity; no timing guarantee.

| Case | Check median old → new (ms) | Build median old → new (ms) | Files byte-identical each build |
| --- | ---: | ---: | ---: |
| Real root | 2,829 → 2,570 | 2,997 → 2,985 | 459 |
| Real /lume-js/ | 2,771 → 2,604 | 2,959 → 2,952 | 459 |
| 1,000 assets | 253 → 242 | 423 → 404 | 1,006 |
| 5,000 assets | 423 → 248 | 989 → 903 | 5,006 |
| 10,000 assets | 782 → 282 | 2,075 → 1,692 | 10,006 |

At 10,000 assets check wall improves 63.9%, build wall 18.5%, meeting the predefined gates. CPU medians 918 → 392 ms check and 2,288 → 1,810 ms build; median max RSS 94,996 → 75,124 KiB and 108,828 → 104,832 KiB respectively. Real-doc build is essentially unchanged; check samples directionally improve, but the small shared-host sample does not establish a broad build-speed claim. Real-doc maximum RSS medians are within roughly 1% across versions. [Machine-readable summary](summary.json) retains all cases and metrics. Larger reading sites have other costs (e.g. navigation and search generation); this only removes the unrelated-file scan.

## Isolated path registration

The [trace script](trace.mjs) instruments a temporary copy of the installed baseline, not the timing path or shipped code. It freezes the exact 459 reserve calls from real root check; the actual trace replay matched [real-paths.json](real-paths.json) byte-for-byte. The [isolated probe](isolated.mjs) alternates two warmup and five measured pairs per sequence, repeated loops for small sequences, each with a newly created registry. Median per sequence: actual459 paths 6.66 → 0.247 ms; synthetic10,007 paths 447.14 → 5.53 ms. These are registration-only, not complete CLI timings; absolute CPU/JIT effects vary. See [raw isolated samples](isolated.json). A trie is unnecessary; the two explicit sets preserve the original slash-boundary rule without introducing a generic path data structure.

## Correctness

The [test](../../tests/output-reserve.test.js) freezes the exact old predicate and compares 51,653 ordered triples/seeded sequences including both prefix directions, case folds, sibling boundaries and state after a rejected insert. Pure oracle includes deliberately unusual Unicode/separator/empty names to check equivalence; actual source path validation remains ASCII and unchanged. The [installed collision probe](collisions.py) compares exact first check/build diagnostics and retains previous output on ten refused cases per mount: file and directory first, case duplicates, reserved 404/manifest/CSS, search, redirect, download collision and Unicode refusal. Legal sibling control succeeds. Both packages agree across all 22 cases; [receipt](collisions.json) includes diagnostic text and manifest bytes. No path, reserved name or unsafe filename admitted by this change.

All 144 tests and both current self-site check/build mounts pass. Frozen 0.44.6 own source produces 31 identical files per mount [receipt](own-final.json); final installed release verifier passes at both bases with 403 source pages, 406 rendered, 2,630 code blocks, 3,561 heading IDs, 4,030 version links, 3,996 local URLs, 1,428 upstream article links, 46 redirects and three unchanged historical unavailable links [actual verifier output](release28-final.txt). The full timing runs compared exact generated file hashes at every successful build (including warmups) and source hashes before/after. Existing HTTP/watch and client-behavior tests ran in the full suite. No fresh browser session or visual claim because the output is unchanged.

## Package and reproduction

- Approved 0.44.6 tar: 294,840 B, 118 members, unpacked932,906 B, SHA-256 `614cdba74623035befe8020fd8f0c28e2ff41f7c30a2cbbf4279d79a8606ac62`.
- Measured 0.44.7 tar: 295,158 B, 119 members, unpacked933,737 B, SHA-256 `f8cb07bb572567fced86531354efc8edb98221ec8bc353f64b3d7b9f3d77ab87`.
- Final 0.44.7 tar: 295,223 B (+383), 119 members, unpacked933,881 B, SHA-256 `c9902ad25eafc256ce92fd3a18823ceccc358b1878009e23a2d81e3d03dbeb7b`. Only release-note prose differs from measured candidate; installed generator bytes identical. Final packed own and upstream corpus verifier replays match the measured version receipts exactly.

Use the [pinned 2.8.0 importer instructions](../../examples/lume-js-docs/README.md#separate-released-site-smoke-test-v280), importing root and mounted separately. Install both tarballs in independent disposable npm projects. Use the installed `src/cli.js` paths. Synthetic fixtures are generated in scratch by the probe.

```sh
node benchmark/output-reserve/trace.mjs OLD_CLI REAL_ROOT > real-paths.json
python benchmark/output-reserve/full.py OLD_CLI NEW_CLI REAL_ROOT REAL_MOUNTED > full.json
node benchmark/output-reserve/isolated.mjs > isolated.json
python benchmark/output-reserve/summary.py full.json isolated.json > summary.json
python benchmark/output-reserve/collisions.py OLD_CLI NEW_CLI > collisions.json
node benchmark/asset-content-type/own.mjs OLD_CLI NEW_CLI CHECKOUT > own.json
```

The [internal measurements visual](evidence/measurements.svg) renders actual captured medians, not simulated terminal output. Regenerate with `python benchmark/output-reserve/evidence/render_measurements.py`; locally rasterized with Inkscape and visually inspected for readability. Evidence stays separate from package and website.
