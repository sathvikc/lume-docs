# Use current Lume SSR to build the documentation

**Decision:** Keep static HTML as the default. Lume Docs uses upstream Lume SSR for the document shell and escaping at build time. Upgrade its narrow vendor closure from 0.1.1 to the approved 0.7.2, not the unrelated historical registry version. Nothing new is shipped to the browser.

## Exact upstream dependency

- Upstream [0.7.2, 22de1abe3a34cd544fa9e8238c6bc9c2bb13d72c](https://github.com/sathvikc/lume-ssr/tree/22de1abe3a34cd544fa9e8238c6bc9c2bb13d72c).
- Locally packed upstream artifact SHA-256: `2cb5b1dc600af2a31f58435c1fa736fb7f42c1eb6458ab3dda0349d30f82e696`.
- Upstream public exports `./render` and `./utils` map to `src/core/render.js` and `src/core/utils.js`. Their imports need only `async.js` and `registration.js`. These four modules and the MIT license match the packed bytes and checkout exactly; [pin and file hashes](../../vendor/ssr/provenance.json). No fork, edits or installation of upstream development dependencies.
- The generator uses `renderDocument` for trusted serialized slots and `escapeHtml` for authored text. The new native `htmlAttrs` option replaces the local opening-tag rewrite for validated RTL/LTR direction. SSR does not sanitize raw slots; existing Markdown sanitization, URL checks, attribute validation and author trust boundaries stay in place.

## Frozen installed build comparison

Baseline Docs 0.38.1 at `ba74d08ef797352a5b194d4e8a0a5b757de073a2` and candidate 0.38.2 were packed and installed independently. Node 24.24.0.

| Actual frozen source | Output files identical per base |
| --- | ---: |
| Lume.js 403 pages, ten versions, no search | 456 / 456 |
| Same corpus, title/body/body-words search enabled | 469 / 469 |
| Pinned Japanese/Arabic Rust Book chapters (including RTL and localized search) | 14 / 14 |
| Own 17-page site, exact same baseline content and config | 27 / 27 |

Each fixture is built at the domain root and its project subpath. No generated file differences for these unchanged inputs, including HTML, CSS, scripts, manifest, redirects, aliases and assets. The historical three declared unavailable-link warnings also match. The candidate's current self-site content additionally contains the new release note, so its actual updated site is separately checked and built rather than described as byte-identical.

## Cost

The four build-time JS modules total 12,644 → 15,317 bytes (+2,673 B, +21.1%). The pre-evidence installed candidate tarball is 266,507 B compressed versus 264,771 B baseline; the docs/provenance change contributes as well. No extra generated browser bytes for frozen inputs.

The [timing receipt](results.json) includes six alternating order pairs of full-process installed CLI builds with search enabled on each real 403-page fixture. The earlier comparison builds warm the filesystem; the timings include process startup, Markdown, validation and file output, not just rendering.

| Base | 0.38.1 median | 0.38.2 median |
| --- | ---: | ---: |
| / | 6.109 s | 4.926 s |
| /lume-js/ | 6.090 s | 6.300 s |

Timing ranges overlap and the two mounts move in different directions. This shared cloud-machine observation is not a renderer speed ranking or a performance improvement claim.

## Replay

Prepare the two independently packed/installed Docs packages. Follow the [frozen ten-version recipe](../../examples/lume-js-docs/README.md) at the historical commit (not the newer 2.8 release recipe) and import at both bases. Follow the [localized corpus recipe](../search-history/README.md). Extract the old Docs content, site and config into a fresh project.

```sh
git -C /path/to/old-docs archive ba74d08ef797352a5b194d4e8a0a5b757de073a2 content site lume.config.mjs | tar -x -C /path/to/frozen-own
node benchmark/ssr-dogfood/compare.mjs \
  /path/to/old-consumer /path/to/new-consumer \
  /path/to/root /path/to/sub /path/to/locale-root /path/to/locale-sub /path/to/frozen-own
```

The script rewrites only disposable source configuration and output; it leaves versioned search enabled for the subsequent browser probe. Review the frozen corpora recipes and do not target an existing site.

For independent upstream pin validation, check out the exact above SSR commit, run `npm pack --ignore-scripts` (no publication), and compare the package SHA and the five recorded file hashes to `vendor/ssr/provenance.json`. Inspect the upstream export mapping and relative imports whenever changing this closure. The installed Docs package's public TS declarations have not changed. `types.ts` is a strict consumer check (copy into the installed candidate consumer as `types.mts` and run TypeScript 5.9.3 with `--strict --exactOptionalPropertyTypes --noEmit --target ES2022`, once using NodeNext module and resolution, once ESNext/Bundler). No new public API or package dependency.

Run the existing candidate [search-history browser probe](../search-history/README.md) on both prepared versioned and locale projects. Then run:

```sh
node benchmark/ssr-dogfood/verify-history.mjs candidate-versioned.json candidate-locales.json
```

This compares the actual new query/result count, ordered-list hash and status to the approved 0.38.1 observation and checks its history restoration and focus. No general browser compatibility, physical device, CDN or screen-reader claim.

## Final checks

The installed candidate passed all 32 actual sandboxed Chromium 156.0.8078.4 search scenarios at both mounts, matching the approved 0.38.1 query counts, exact ordered-result hashes and status, restoring all 128 return/reload points and returning focus in all 28 keyboard-first cases. The existing probe also checks 32 JavaScript-disabled lists, Clear, edits, literal malicious-looking input, no outside requests and no page errors. No persisted BFCache event was observed. See [browser receipt](browser.json). This is measured local browser behavior, not provider or physical-device certification.

The current self-site, compared to the frozen source **using the same installed candidate**, changes only `release-notes/index.html`, `_search/index.html` and `manifest.json` at each base (new release note). All 24 remaining generated files match. See [own-site receipt](own-diff.json); replay with `node benchmark/ssr-dogfood/own-diff.mjs /path/to/frozen-own /path/to/disposable-current-own /path/to/new-consumer`.

All 120 tests pass (118 existing and two vendor/render contract tests). Updated own-site check/build passes at / and /lume-docs/. The installed public TypeScript declarations have identical SHA-256 `91294c6e4f66283c3b327eb99b508c70fd6594cada6e4b7508c5c8828783a9b0`; the strict TypeScript 5.9.3 NodeNext and Bundler consumer checks pass. No new client script, runtime API, npm publication or deployment.

Final artifact (after adding the evidence to packed adoption docs): 266,998 B, SHA-256 `8cc8b3edb0dbc621fbddfd20cbba7962d06084cde56ba64f5ebd294d3e32780e`. The comparison-tested artifact SHA-256 is `1fc069338a36e0e877af12d59bc4abb14337a5d6e2e92d544fd40b73d32513bf`; the two installed package directories differ only in `docs/design/ADOPTERS.md`. Baseline artifact SHA-256 is `3252004a96fdbe8fc5dfd88092b9f0bfe4884ea1a90387279f6f012d891da2ab`.
