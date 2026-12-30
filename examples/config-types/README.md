# Configuration type adoption

The installed 0.31.1 package at revision `06408ea357167999f010f1de5ee7c56d0b426072` emitted TS7016 (no declaration for lume-docs) and TS7031 (the destructured pageLinks file parameter implicitly has any type) on this real consumer:

```ts
import {defineConfig} from 'lume-docs';
export default defineConfig({ search: 'bad', theme: {pageLinks({file}) {return []}} });
```

0.32.0 published the existing API's declarations; 0.32.1 corrects explicit undefined on optional config fields and collection null inheritance for frontmatter, search and heading mode to match the runtime. Supplied message entries still require strings, and required fields stay required. No runtime config loader change. See the [JavaScript API guide](../../content/reference/api.md).

## Replay

Pack the exact 0.32.0 baseline checkout (revision `083b5293350123394b92f495c31f4b416638d07b`) and current checkout separately. The revised positive fixtures fail against 0.32.0 under exact optional-property checking (TS2322, TS2375 and TS2379), then pass against 0.32.1. In two **new disposable directories**, install the appropriate tarball. The consumer tools are optional and pinned for this proof, not generator dependencies:

```sh
npm install --ignore-scripts /absolute/path/to/lume-docs-0.32.0.tgz
# In the candidate directory:
npm install --ignore-scripts /absolute/path/to/lume-docs-0.32.1.tgz typescript@5.9.3 typescript54@npm:typescript@5.4.5
cp /absolute/path/to/lume-docs/examples/config-types/{positive,negative}.{mts,mjs} .
cp /absolute/path/to/lume-docs/examples/config-types/verify.mjs .
node verify.mjs
```

From the source checkout, run the output comparison (both disposable directories must not already contain a generated config or docs):

```sh
node examples/config-types/verify-output.mjs /absolute/path/to/baseline /absolute/path/to/candidate
```

This output comparison is a record of the 0.32.0 to 0.32.1 change. Later packages also export `serve`, so run it only against those two versions. `verify.mjs` is the type check to keep current.

## Measured result

- Both compiler versions in strict mode with exact optional-property checking, ES2022, NodeNext and Bundler: valid JS and TS fixtures pass, 26 TS and five JS expected-error directives are consumed, all 36 actual dictionary keys agree with the declaration. The fixtures cover site/collection conflicts, nested option misspellings, invalid unions, callback context/results, navigation groups, provenance, snippets and aliases.
- Four real TypeScript language-service completion contexts (top-level, theme, dictionary, callback page properties) in JS and TS for both compiler versions: 16/16 checks pass. This exercises the language service, not a particular editor's rendering.
- Actual installed CLI init/check/build: six default files byte-identical, then 18 files at each of `/` and `/project/` for the rich two-collection fixture. The fixture includes null inheritance and explicit optional undefined, RTL, messages, explicit translated links, site URL/sitemap, search, CSS, callbacks, snippets, downloads, aliases and redirect. A compiled TypeScript API client using normalizeConfig/check/build produces the same 18 files for each mount. All 42 old/new output files match; explicit undefined also builds the same six default files in both versions. The resolved collection inherits all three nullish settings, while four invalid runtime probes in each version reject site null, an undefined message entry or a required field set to undefined. No change to rendering or client assets.
- All 89 generator tests pass; own-site check/build passes with 17 pages and three assets at both mounts. The self-site docs were intentionally edited, so its HTML is not claimed byte-identical. No full historical corpus replay or physical editor/browser run is claimed for this type-only change.

The contract checks documented option types, not arbitrary JavaScript, path/URL safety, required placeholder content, page existence, cross-option relationships or all possible structural excess properties of variables. The CLI still runs trusted mjs. Maintain declarations and this check together when changing public options.
