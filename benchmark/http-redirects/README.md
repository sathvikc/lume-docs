# HTTP redirects preserve moved-page bookmarks

An ordinary generated redirect is a 200 HTML page. Without JavaScript it can get the reader to the new page but loses the incoming heading fragment. The optional [host-rule recipe](../../docs/reference/http-redirects.md) exports exact same-origin 3xx rules from the already validated build, without changing any generated file.

## Reproduce

Follow the [pinned v2.7/v2.8 promotion setup](../../examples/lume-js-docs/README.md#preserve-preview-bookmarks-when-promoting-v280). Build the old original site before fetching the v2.8 tag, and then the released original site. The fixture depends on the pinned Lume.js checkout and its installed parser. Install the unchanged baseline package from commit `811cec725705282e6c8a09472779b48aeca98bc8` and pack/install the candidate in separate projects.

With actual Chromium and Playwright Core available:

```sh
PLAYWRIGHT_CORE=/absolute/path/to/playwright-core/index.mjs \
CHROMIUM=/absolute/path/to/chrome-headless-shell \
node benchmark/http-redirects/verify.mjs \
  ../lume-js-release28 ../original-site ../original-release28 \
  ../baseline/node_modules/lume-docs/src/cli.js \
  ../candidate/node_modules/lume-docs/src/cli.js
node --test benchmark/http-redirects/export.test.mjs
```

The proof generates actual historical and release Markdown collections at both bases, audits the source-file matches and every article ID of the 47 retired preview pages, and adds only those reviewed route pairs to a disposable generated config. It compares old and candidate installed package file hashes before and after configuring the promotion. It executes the installed exporter for both providers and checks that both leave the entire output tree untouched.

A loopback Node HTTP server reads the emitted 302 rules. It intentionally copies the request query to the `Location` ahead of any fixed fragment. Without page JavaScript, actual Chromium navigates every retired preview URL and every original legacy directory alias, reaches an article, retains the requested query and lands at the requested ID or the explicit fixed ID. Raw HTTP checks assert each 302 and exact local `Location`; a separate static-only server establishes the HTML fallback control. A small separately generated site checks a renamed heading alias and explicit Unicode destination. Negative controls reject malformed or external paths, duplicate/live routes, chains, wrong bases, provider limits, and stale fallback files.

No actual CDN, provider parser, deploy or GitHub Pages behavior is measured. Provider rule syntax and limitations are taken from the [Cloudflare Pages](https://developers.cloudflare.com/pages/configuration/redirects/) and [Netlify](https://docs.netlify.com/manage/routing/redirects/redirect-options/) guides. The local proof uses standard HTTP fragment inheritance, as defined in [RFC 9110 §10.2.2](https://www.rfc-editor.org/rfc/rfc9110.html#section-10.2.2); incoming-query handling is an explicit choice in the local server, not an HTTP inheritance rule.

## Observed result (2026-12-26)

Node 24.24.0 and Chrome for Testing headless shell 156.0.8078.4, with JavaScript disabled in the browser contexts:

| Check | Root | /lume-js/ |
| --- | ---: | ---: |
| Retired preview bookmarks landing at the old ID | 47/47 | 47/47 |
| Original directory aliases, including fixed destination | 46/46 | 46/46 |
| Renamed alias and fixed Unicode/alias controls | 3/3 | 3/3 |
| Exact 302 header and final query/fragment | 96/96 | 96/96 |
| Article IDs found on the real moved pages | 358/358 | 358/358 |
| Baseline and candidate default output files byte-identical | 459/459 | 459/459 |
| Baseline and candidate promoted output files byte-identical | 506/506 | 506/506 |
| Static-only representative reached destination | yes | yes |
| Static-only representative kept incoming query or fragment | neither | neither |

The exporter emitted 93 exact rules per provider per base for the real release promotion, plus three deliberate controls. Each full-file hash comparison included the generated HTML fallbacks; output was unchanged by exporting rules. No page errors or external requests were observed. These are one selected bookmark per actual moved/alias route and three controls, not exhaustive navigation of every section or a guarantee of semantic equivalence. The structured [observations](results.json) are copied from the verifier's actual output.

102 tests passed, including the two recipe unit checks; the Lume Docs self-site passed check/build at root and /lume-docs/. Runtime source, version and dependencies are unchanged.
