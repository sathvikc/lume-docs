# Repair independent broken links together

An ordinary check stops at the first invalid URL. On a large migration, a read-only grouped check can remove unnecessary repair cycles without changing validation rules.

## Reproduce

Use the actual pinned ten-version [Lume.js importer](../../examples/lume-js-docs/README.md#build), source commit `d03d08b05336e83635b9eafefc8f39daddde182f` ([MIT license](https://github.com/sathvikc/lume-js/blob/d03d08b05336e83635b9eafefc8f39daddde182f/LICENSE)), at `/` and `/lume-js/`. Install packed 0.37.0 (commit `bac7f403c5fbe75725f5c3ed97778728a343c1b1`) and 0.38.0 separately.

```sh
node benchmark/all-links/probe.mjs /abs/root-project /abs/subpath-project \
  /abs/baseline/node_modules/lume-docs/src/cli.js baseline /tmp/baseline.json
node benchmark/all-links/probe.mjs /abs/root-project /abs/subpath-project \
  /abs/candidate/node_modules/lume-docs/src/cli.js candidate /tmp/candidate.json
```

The verifier uses temporary copies of 403 actual source pages in ten version collections. The original corpus is unchanged. It opts into frontmatter for the latest collection, builds a valid site, then injects eight independent controlled errors into real pages across four collections: a generated frontmatter action, missing page, missing heading, missing image, external image with synthetic user info, local query with synthetic token, reference-style link and a sanitizer-removed URL. These are **injected test defects**, not claims of existing upstream failures. The existing three explicitly declared unavailable v1.0 links are separate warnings on a clean successful check.

The baseline repairs only the first diagnosed controlled edit and checks again until all are fixed. The candidate checks all controlled errors together, repairs the full set, and checks once more. Additional default-check/build and safety-prerequisite controls are not counted as author repair cycles.

## Observed result

| Each deployment base | Baseline ordinary check | Candidate grouped check |
| --- | ---: | ---: |
| Controlled errors reported per initial invocation | 1 | 8 |
| Failed checks to identify all eight independent errors | 8 | 1 |
| Checks including final successful repair check | 9 | 2 |

The candidate returned precisely the same eight diagnostic messages and order as the eight separate baseline failures, including actual collection, source-relative file, usage location or frontmatter field, and redacted destination. Both repaired checks kept the same three existing declared unavailable-link warnings. The last valid output remained byte-identical throughout failed checks and build; source copies were restored. A malformed frontmatter block and a symlink to a controlled local sentinel stopped the candidate before producing any grouped link report.

The 100-message cap and explicit additional-error marker are separately exercised at exactly 100 and 103 synthetic errors. This is a link/image traversal check after graph prerequisites pass, not a general multi-error compiler. Remaining validation stops after collected errors; there is no network link checker, no filesystem traversal beyond existing validation, and no output write. See [results](results.json). These are measured invocation counts on the specified fixture, not a universal wall-clock speedup.

The original unmodified importer configuration also passed ordinary installed check/build with both packages and opt-in check with the candidate; all 456 generated file hashes per base were identical.
