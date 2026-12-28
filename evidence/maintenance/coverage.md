# Release checks

## Current policy (0.44.9)

The maintainer chose 100% statements, functions and lines in each authored JS file and at least 99% branches overall. The verified 99.18% (2,793 of 2,816 branches) remains the minimum baseline, along with each file’s uncovered branch cap. Tighten those limits with real improvements. No ignores, excluded source files, artificial assertions or regressions. The 23 remaining ranges still count as misses. See [release evidence](../releases/0.44.9.md).

The earlier checks below preserve the original measurements and outcomes under the former 100% branch release gate.

## First pass

The docs now follow the Lume.js checkout at [d1cb63c](https://github.com/sathvikc/lume-js/tree/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd): one maintainer guide, short PR and commit checklists, a separate release checklist, readable public guides, and a test gate that measures all four coverage metrics. This is development work. **Not ready for main or publication.**

## What changed

- Added read-only CI for Node 20, 22 and 24 plus Chromium, a clean docs build at two bases, and an installed archive check. Unlike Lume.js, Lume Docs does not have a publish or deploy workflow. Pushing a branch or a tag cannot publish a package.
- Made `AGENTS.md` the maintainer contract and kept the existing `CLAUDE.md` import. Shortened the public guides and added a starting point for the older decisions and benchmarks. Original fixture inputs, results, and research receipts are unchanged.
- Kept all authored source, shipped declarations, Lume SSR 0.11.2 and Lume.js 2.8.0 byte-for-byte. No page rendering, client asset, published API or production dependency changed. The package is still 0.44.8 and has no new tag.

## What ran

- **149 tests.** Added real failures/controls for config groups, invalid download inputs, filesystem entries, CLI help and different history states.
- **Local Chromium 143, two mounts.** Checked script-free reading, heading links, 404, keyboard skip navigation, 320px reflow, exact clipboard contents, no action on synthetic click, denied clipboard, missing client assets, search, back navigation and clear. This does not test a physical device, WebKit, Firefox or every assistive technology. [Desktop](desktop.png) · [Mobile](mobile.png).
- **Installed tarball.** Verified CLI init/check/build, package version, root API, route bytes and GET/HEAD at `/` and `/project/`. Strict TypeScript and JavaScript fixture checks passed in NodeNext and Bundler. There is no exported package subpath to test.
- **Real content.** Our site checked and built 17 pages and five assets at `/` and `/lume-docs/`. The installed package also checked pinned Starlight (two pages) and VitePress (four pages) at `/` and `/test/`, with browser widths 320px and 1280px and JavaScript off. [Exact external receipt](external-corpus.txt). Historical upstream inputs stay in their own reports.
- **Size.** The archive is 296,739 B compressed versus 295,820 B before (+919 B); unpacked is 938,215 B versus 935,971 B (+2,244 B). This is Markdown and package metadata, not downloaded browser assets. No performance improvement is claimed. [Archive hashes](package-size.json).

## What coverage says

| Run | Statements | Branches | Functions | Lines |
| --- | ---: | ---: | ---: | ---: |
| Baseline, Node tests only, all source files | 93.78% | 94.43% | 98.72% | 93.78% |
| First pass, Node and actual Chromium | 99.56% | 94.47% | 100% | 99.56% |

The second run measures more branches because browser-only code ran. Compare the actual counts, not just the percentages: 2,546 of 2,557 statements and lines, 2,512 of 2,659 branches, and every one of 247 functions. [Per-file receipt](intermediate-coverage.json).

The report includes all handwritten `src/**/*.js`, including the CLI, and combines Node and Chromium V8 coverage. When the generator embeds a function in a search script, the browser check only maps the coverage of exact authored function bytes back to that source. CSS, declaration files and pinned dependencies do not have authored JavaScript coverage; output checks, type fixtures and provenance tests cover those separately.

`npm run validate` fails if the number of uncovered branches or lines grows in any file. New source files must start at 100%. `npm run coverage:strict` rejects any misses at all, and it is still red: 11 statements/lines and 147 branch ranges. CI requires the strict check for main. Nothing is excluded to make the report look better.

## Next tests

Start with CLI preview/startup and the renderer/build boundaries. Then work through malformed but ordinary content/config inputs and browser cases. Existing tests can inject host failures where a deterministic real filesystem failure is not possible. Some branch ranges are redundant or depend on a path changing between two system calls; prove which those are before treating them as limitations.

## Second pass: full line, statement and function coverage

**167 tests passed. Statements, lines and functions are 100%. Branches are 96.95%.** We still have 83 of 2,723 measured branch ranges to resolve, so the main/release gate stays red.

The new checks exercise real static and watched HTTP GET/HEAD behavior, an interrupted output swap, invalid configuration and old bookmark cases, stage cleanup after a failed filesystem operation, an occupied port, repeated browser scripts, and Arabic right-to-left search. An IPC signal asks the test CLI subprocess to save its actual coverage before shutdown. It doesn't change any source under test.

[Second coverage receipt](coverage-pass-2.json) · [All 83 branch locations](remaining-branch-ranges.json). We tightened the evolution limits to this measured result. No ignores or coverage-only changes to shipped code.

The biggest remaining groups are CLI and renderer (13 each), source inspection (7) and watched preview (6). There are also narrower cases in search, asset handling and the browser.

- **Clearly reachable:** default-port selection on an isolated loopback host, unusual but valid author/content options, and clipboard enhancement skipped when a browser capability is unavailable. Use a real browser or real input.
- **Requires a controlled host failure:** files changing between two reads, or an error while closing a response or replacing output. Make the failing boundary deterministic and check that the last good site is preserved. Avoid timing a real race.
- **Invariants to review, not to fake:** `legacy-spa.js:34` checks for a leading slash even though each producer of that parsed route supplies one before decoding. `index.js:170` has a fallback for an omitted pager label, but both callers always supply a validated string. `downloads.js:6` accepts undefined even though its only production caller skips calling it for undefined. Some name comparators have an equality arm for collections where keys are unique. Retain these guards and review them separately rather than feeding unsupported inputs to a private function just to turn a range green.

The root build is 349,719 B versus 349,103 B: 616 B of extra HTML from the prose changes. Both emitted JavaScript assets are byte-identical, including their compressed sizes. [Site files and hashes](site-size.json). No version bump, tag, deployment or publication.

## Third pass: Node 20 and browser fallbacks

**174 tests. 100% lines, statements and functions; 97.44% branches (2671/2741, 70 missed).** The new checks cover missing clipboard visibility, empty-query navigation, the default server port, host directory order, stylesheet order, and clearer author errors. The later Chromium visit now collects coverage in a separate capture, before navigating away can discard earlier execution counts.

The [first hosted run](https://github.com/sathvikc/lume-docs/actions/runs/52238045608) passed on Node 22 and 24, including the browser and packed consumer checks, but failed a Node 20 shutdown assertion. That assertion had reused an old keep-alive socket, which returned ECONNRESET. It now opens a fresh connection and still requires ECONNREFUSED. Official Node 20.20.2 passed the focused replay three times and the full 174-test suite. The server code did not change.

[Third coverage receipt](coverage-pass-3.json) · [Remaining spans](pass-3-branch-ranges.json). Each span lists start line, start column, end line and end column. The strict gate still blocks main and any release.

See [the guard and boundary follow-up](guard-coverage.md) for the next verified branch pass.

See [the search and watch follow-up](search-and-watch-coverage.md) for the 98% branch checkpoint.

See [the remaining branch checklist](remaining-branches.md) for the 98.36% checkpoint and the remaining 45 ranges.

See [the final ordinary/host pass and remaining defenses](release-gate-ranges.md) for the 99.13% branch checkpoint.

See [controlled parser recovery](parser-recovery.md) for the next coverage-only check (99.17% branches).

See [nested section search](search-sections/README.md) for the 206-test checkpoint (99.18% branches).
