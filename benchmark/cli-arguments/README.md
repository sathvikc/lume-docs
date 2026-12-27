# Refuse unexpected CLI arguments before doing work

The documented CLI takes `init` and `build` without operands and `check` with only the optional `--all-links`. In 0.44.4, `init docs-new` silently created `docs/index.md` and `lume.config.mjs` in the current folder. A misspelled `build --unknown` ran a real build, replacing owned output; `check --unknown` performed a check and loaded author configuration. An out-of-range `serve 65536` refused the port, but loaded config first. A typo should not perform author work or run config.

0.44.5 refuses those arguments before any writes, config import or binding. It also refuses extra operands on `--help`/`--version` and non-decimal port syntax; preview accepts decimal 1–65535, and serve retains its documented decimal 0–65535 (0 selects a free local port). Valid documented syntax, including both preview flag orders and `check --all-links`, is unchanged. Scripts using previously ignored undocumented arguments should remove them. This does not alter the JavaScript API or rendering/runtime dependencies.

The [actual installed probe](probe.mjs) uses the two tarballs and the unchanged real 0.44.4 own documentation (17 pages, five assets) plus a trusted config canary. On both `/` and `/manual/`, plain check/build and two GET/HEAD pairs per package matched all 31 output files byte-for-byte. After a valid source edit, the baseline bad build replaced its last-good output, while the candidate refused and preserved all bytes without loading config. The invalid check and out-of-range serve also did not load candidate config. In candidate watch, rejected CLI, a broken link and repair preserved the original valid output. Separately, the init probe shows an existing README is preserved and no new file is created on refusal. All 141 tests and both current own-site mounts passed, including existing unowned-output, symlink, watch, valid preview and ephemeral serve tests. No browser visual claim: this is terminal/HTTP behavior.

```sh
node benchmark/cli-arguments/probe.mjs /path/to/old/node_modules/lume-docs/src/cli.js /path/to/new/node_modules/lume-docs/src/cli.js /path/to/checkout
```

The baseline package is the approved exact 0.44.4 tarball SHA-256 `e04cf8262dc33a93638888b0f2207cfd62c96190b541b01899c0d065cadeb352`; candidate 0.44.5 is `e27ab02eaa6e5696aa7ed6c45673564c7829b430aeccd8c2a472097c75fe08de`. Both have 117 packed members; only CLI source, package version and two public docs files differ. Compressed tar size 294,414→294,664 bytes; total unpacked file bytes 931,721→932,517. No new browser JavaScript. The evidence folder is not packed or part of published docs. This is a scoped correction, not a generic CLI framework or speed claim.

## Internal terminal evidence

`evidence/terminal.svg` renders the actual captured CLI stdout/stderr, exit codes and file/config observations from `results.json`. It shows the user-facing command form; the probe invokes the installed binary through Node. Usage lines wrap for readability; labels summarize actual measured state. No simulated results. Regenerate with `python benchmark/cli-arguments/evidence/render_terminal.py`. The 1400×890 rendering was rasterized locally with Inkscape and visually checked. The two panels are readable and no text is clipped. This removable evidence is deliberately absent from the public website and package.
