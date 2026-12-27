# Authored Footnote label heading correction

This replay tested Lume Docs commit `fa6f21fd145243938b00dc42a1e9a33649527500`, tree `5ff8293f752a5e160d0268fd4c4446ce6a7af9c8`, against its parent `d8b8d2a70ac9eaf5eaebebdd4056266b44ba0d0e`, tree `2a2c4606131cb62380bd19731601558333b168eb`. The original copied-heading-links benchmark files have no diff against that parent.

## Frozen failure and correction

```md
# Entry

## Footnote label

[Source](#footnote-label)
```

The parent package emits `<h2 id="user-content-footnote-label">Footnote label</h2>` and an outline link with `href="#user-content-footnote-label"` in safe mode. Appending `[Copied outline](#user-content-footnote-label)` makes its CLI report `index.md:7:1: #user-content-footnote-label (heading fragment not found in target page)` at both mounts. The corrected tarball accepts that exact outline fragment through `check`, `check --all-links` and `build` and preserves the canonical heading ID and both compiled links.

The diagnostic added to a disposable copy of the parent traversal showed the authored label with a source position and a root parent, and the generated label with no position as child zero of a section with `dataFootnotes: true`. Both had the same ID after the selected mode's heading transformation. Raw counterfeit markup made no such AST element. See the [safe-mode AST](ast-safe.jsonl) and [GitHub-mode AST](ast-github.jsonl). The shipped check uses the generated section and child index together with the safe ID. The alias reservation remains a separate check.

The [authored probe](probe-authored.mjs) used each installed CLI and captured the [authored replay](authored-replay.json). With Chromium 156.0.8078.79 and page JavaScript disabled, direct fragment navigation and clicking the copied link selected the actual `h2:target` in safe and GitHub modes at `/` and `/project/`. GET bodies matched the built page, and HEAD verified status and MIME. Controls covered generated-only fallback, raw counterfeit markup, alias keys and targets using the reserved slug, authored/generated duplicates, malformed encoding, and source-slug priority when an authored slug begins with `user-content-`.

## Fresh baseline replays

- `npm test` passed 139 tests. The current site checked and built with 17 pages and 5 assets at both `/` and `/lume-docs/`. See the [test output](tests.log).
- The unchanged Japanese Rust Book harness ran against a fresh pack of baseline `c46b989aa7224905d74b4d92f264d7d8e16da2a5` and the corrected installed tarball, using Playwright Core 1.61.1, Chromium 156.0.8078.79 and Node v24.22.3. At both mounts it exercised native fragment navigation with JavaScript disabled, static preview, on-demand SSR, startup prerender, GET and HEAD, watch rejection and last-good retention, and exact restoration. See the [fresh harness receipt](japanese-replay.json).
- The own site built from the original 0.44.3 content with all three installed tarballs produced 31 identical files at each mount. Aggregate SHA-256 values match the original receipt, `8c3a19234be10e93c3c013d2017a09ee4cf9f2bd0a9aa604552895dd45a6bfa2` at `/` and `b2488b5d1c4c002ff1a7c019ccf1ccf8ccc812d34785cf4438e2acd97c27b331` at `/lume-docs/`.
- The independently built upstream Lume.js v2.8.0 site at `d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd` was the input to the release verifier. The corrected installed CLI passed at `/` and `/lume-js/`, including 403 source pages, 406 rendered pages, 2,630 code blocks and 3,561 upstream heading IDs per mount. See [verifier output](release28-verifier.log) and the [output byte comparison](release28-parity.json).

## Installed package

`npm pack --ignore-scripts` used npm 11.19.1. The tarball produced after committing matched the tested tarball byte-for-byte. Both 0.44.4 tarballs contain 117 entries. File contents changed only in `package/src/index.js` and `package/content/release-notes.md`. There are no added or removed paths or changes to dependencies or client assets.

| 0.44.4 build | Packed bytes | Unpacked bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Parent | 294,308 | 931,355 | `aa5d2ac0ae974e735f10c5c38b4ceb01389f486d2ff2a5d820dd9250e78ff016` |
| Correction | 294,399 | 931,721 | `2e9a687d60787cb00aa1e8f2ebd84cbd3bce24c54975bbfcec7231d836d6007c` |

The released corpus matched the parent byte-for-byte in all six configurations. Both mounts matched 459 files with search disabled and 472 files each with title and body search. The new receipt matches the original `release28.json` byte-for-byte.

The Git push advanced only `refs/heads/evolution/lume-docs` from `d8b8d2a70ac9eaf5eaebebdd4056266b44ba0d0e` to `fa6f21fd145243938b00dc42a1e9a33649527500`. A fresh remote lookup confirmed the new ref and verified main at `5efda70ead0b23f7ce0e2990ad74e4b677389f89`. The tarball was installed locally for testing. The browser evidence covers Chromium and the tested loopback mounts.

## Archived files and scope

| Original-run evidence | Files |
| --- | --- |
| Frozen safe-mode failure | [Markdown with the copy](frozen/index.md), [config](frozen/lume.config.mjs), [pre-copy HTML](frozen/before-copy.html.txt), [CLI diagnostic](frozen/safe-check.txt) |
| Authored browser, HTTP, CLI and negative controls | [Probe](probe-authored.mjs), [receipt](authored-replay.json), [safe-mode duplicate diagnostic](ast-safe.stderr), [GitHub-mode duplicate diagnostic](ast-github.stderr) |
| Japanese benchmark | [Existing harness](../verify.mjs), [fresh receipt](japanese-replay.json) |
| Full test suite | [Console log](tests.log) |
| Package metadata | [0.44.3 baseline](pack/baseline.json), [parent 0.44.4](pack/previous.json), [tested 0.44.4](pack/candidate.json), [post-commit 0.44.4](pack/committed.json) |
| Historical upstream build | [Root log](lume-js-root.log), [subpath log](lume-js-subpath.log) |
| Historical output | [Release verifier](../../../examples/lume-js-docs/verify-release-28.mjs), [corpus comparator](../../locale-search/verify-default-corpus.mjs), [verifier output](release28-verifier.log), [parity receipt](release28-parity.json) |
| Original self-site output | [0.44.3 root](self-site/site-baseline-_.sha256), [0.44.3 subpath](self-site/site-baseline-_lume-docs_.sha256), [parent root](self-site/site-previous-_.sha256), [parent subpath](self-site/site-previous-_lume-docs_.sha256), [correction root](self-site/site-candidate-_.sha256), [correction subpath](self-site/site-candidate-_lume-docs_.sha256) |

The baseline 0.44.3 source tree is `55ac991c590d90982614813232ee1fffed426cec`. The upstream Lume.js v2.8.0 tree is `3fcd5e3ead4baca78ce5b54ad2e6c0fbe37ab81d`. The Japanese receipt contains the pinned source commit, tree and blob hashes. The probe imports Playwright from a sibling `probe/node_modules` and uses the installed CLI shims in sibling `previous/node_modules` and `candidate/node_modules`, all relative to the script.

The surviving browser and HTTP records are assertion receipts. The run did not save screenshots, browser traces, or separate HTTP request and response dumps. Successful authored CLI calls and alias-reservation checks are represented by assertions in the probe. The AST instrumentation, self-site commands and package-entry comparison ran inline in the original shell session. There are no standalone scripts or machine-readable receipts for those commands beyond the retained AST output, self-site manifests, pack metadata and summary above. The archival commit used the original files without rerunning the checks.
