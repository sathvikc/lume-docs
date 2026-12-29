# Ordinary `.markdown` files

The generator now recognizes `.markdown` alongside `.md`. There is no new parser, configuration option or browser dependency. Both filenames produce the same directory route and use the same checked link resolver, sanitizer and navigation path. Two files that would reserve the same output path still fail before writing. The default `init` still creates `.md`.

## Real migration

[GitHub Markup](https://github.com/github/markup) documents `.markdown` as ordinary Markdown. Two pinned public projects show why this matters:

- [Linenoise README](https://github.com/antirez/linenoise/blob/a473823d74b93eab2ba83480df16ed37617493f2/README.markdown), BSD 2-Clause: one page; the previous release required renaming it.
- [JSON Schema CLI reference](https://github.com/sourcemeta/jsonschema/tree/5a5c66f97991f6491d976e35ae7f748ec423ba60/docs), AGPL-3.0: all 18 Markdown pages, including its nested guide. The previous release rejects the first file. Renaming all 18 filenames still fails because relative links retain `.markdown`. Rewriting 32 author link destinations lets the old package build. The new package reads every original filename and destination. No content or links were rewritten for the new package. Entry is explicitly `/configuration/` because this source subset has no index page.

The test compares old-package output after the explicit workaround with new-package output from the original corpus. It does not claim to replicate either project’s website or support its custom markup. Third-party source files and screenshots are downloaded or generated locally, not redistributed here.

## Results

| Fixture and mount | Pages | Generated files | Different files | HTTP GET/HEAD pairs | Old/new median build, ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Linenoise `/` | 1 | 10 | 0 | 24 | 320/298 |
| Linenoise `/project/` | 1 | 10 | 0 | 24 | 343/371 |
| JSON Schema CLI `/` | 18 | 27 | 0 | 75 | 506/575 |
| JSON Schema CLI `/project/` | 18 | 27 | 0 | 75 | 509/786 |

All 74 generated files match byte-for-byte across the two packages. The new package also serves those files through preview, request-time and prerendered modes. Actual Chrome 156 confirmed 12 script-free cross-page reading transitions and 12 interactive search activations. The original own-site `.md` fixture generated 31 byte-identical files at each mount. Browser JS, the pinned Lume SSR 0.11.2 closure and Lume.js vendor are unchanged.

Build times are five alternating process runs on the same migrated inputs. The samples were noisy and other work was running; some candidate medians are slower. No speed improvement or absence of a performance regression is established. The [raw receipt](receipt.json) contains every sample and generated file hash, with raw, gzip and Brotli byte counts.

[Mixed filename homepage](mixed-home.png) and [linked page](mixed-linked-page.png) are original, small example screenshots taken with JavaScript disabled at a mounted URL. The cross-page link and return work with no script. They show the result, not a new UI.

## Reproduce

Use actual packed/extracted old and new packages with their locked dependencies installed. Clone the two source repositories and check out the exact revisions above. Run from the current repository, where Playwright is installed:

```sh
CHROMIUM=/path/to/chrome node benchmark/markdown-suffix/verify.mjs \
  /path/to/old/package /path/to/new/package /path/to/linenoise /path/to/jsonschema /tmp/markdown-proof
CHROMIUM=/path/to/chrome node benchmark/markdown-suffix/example.mjs \
  /path/to/new/package /tmp/markdown-demo
```

The verifier creates temporary projects, checks both packages, uses only loopback HTTP for browser tests, generates local screenshots and removes its temporary projects. It does not use third-party config or execute the Markdown. [Package and frozen-site hashes](packages.json) and [coverage receipt](coverage.json) record the exact validation inputs.
