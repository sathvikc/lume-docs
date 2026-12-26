# Client-only reading viewer: research, not a new mode

**Question.** Would a JS-required documentation viewer embedded in an existing application benefit from client-only article construction? This is a possible niche, not a confirmed user request for an app or a CMS. Public package documentation still needs readable links and articles with JavaScript off, so CSR is not a substitute for static HTML. The portal remains parked.

Current product: SSG default, optional loopback request-time SSR, optional explicit selected startup prerender. All share the validated content/layout and output assets. An embedded app could integrate a static docs page or selected exported HTML directly today; CSR is not needed for authorization or offline access. Private content requires real server permission checks no matter where DOM is constructed; this study uses only public source. Offline needs an explicit bundled/cache/runtime delivery strategy and coherent updates. No private data, service worker, native WebView, production host or deployment is involved.

## Relevant approaches (primary documentation)

- [SvelteKit page options](https://svelte.dev/docs/kit/page-options) separates initial server rendering, prerendering and client behavior, with SPA use for app-like routes. This distinction supports retaining ordinary reading HTML rather than forcing all routes through client code.
- [Nuxt rendering modes](https://learn.nuxt.com/en/concepts/rendering-modes) describes browser-only rendering's JS/data startup cost and contrasts universal and hybrid rendering.
- [VitePress](https://vitepress.dev/guide/what-is-vitepress) serves initial static HTML and supports subsequent client navigation; it is a useful path to evaluate independently if transitions, rather than first article delivery, are the bottleneck.
- [Google Search JavaScript guidance](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics) describes the extra rendering stage for app-shell content and recommends server/pre-rendering for users and crawlers that cannot run JavaScript. This is a documented distinction, not a measured SEO rank.

## Disposable prototype

Exact approved Docs0.41.1 at [97434ff](https://github.com/sathvikc/lume-docs/commit/97434ff57a78d3d62f208e8dc621d94ee7844f2e), installed tar SHA256 `4129600c4e3a963f447a5eaa1693441df6d20423955cc70c75ebc82caf347b8e`. No changes to product runtime, package, dependency, upstream or default outputs. The same [historical 403-page real pinned Lume.js and localized Rust Book corpus](../ssr-08-dogfood/README.md) provides the actual static generated pages and validated links/IDs/metadata, not synthetic prose. Four selected historical state/effect/current/archive/next article routes, two Japanese/Arabic routes; both root and project mounts. Browser Chrome156.0.8078.4, Playwright Core1.64.1, Axe4.11.1.

The research viewer uses the installed current Lume.js2.8 seven-export asset from the approved source artifact. Lume `state`, `repeat`, `bindDom` and `batch` own the reactive route article replacement and status; native URL/history, fetch, focus and scrolling handle platform duties. Data is extracted from validated static article output using an inert DOMParser **during fixture preparation only**, serialized as JSON node descriptors. The browser builds a deliberately restricted safe element tree from text nodes and explicit tag/attribute/scheme allowlists. No raw HTML injection, client Markdown parser, script-string execution or parallel reactive UI runtime. A second representation still raises real maintenance concerns. The limited schema refuses images, scripts, arbitrary attributes, iframes, forms and unsupported content; this is a restricted prototype, not a general HTML sanitizer or a supported export format. Unknown payload/route, active elements, event attributes, unsafe URLs refuse. Selection is fixed, origin-checked, no user-derived filesystem paths. CSP restricts scripts/styles/connect/images to self, no external fetch. The nav and CSS are common to minimal static and CSR viewers; article text, heading IDs, links, title and languages match. Initial CSR shell intentionally contains no article or hidden pre-render fallback, and disabled JS explicitly reports that the viewer needs JavaScript. No feature parity claim for complete site theme, search, version menu, code copy, plugins, arbitrary HTML or demos. Full actual existing docs delivery is measured separately as context (not an equal-chrome comparator).

The first comparison caught optional full-site code-copy buttons contributing extra text to two selected archived/localized articles; the final probe reports their counts and compares reading article text excluding only those controls. The restricted embedded viewer has no copy enhancement; the equivalent static mini viewer also omits it. The full baseline retains its actual richer feature set.

## Measured comparisons

[Raw first study](results.json) / [summary](summary.json): 3 independent fresh browser contexts per mode and mount; 60 walks total. Two passes over 4 selected historical or 2 localized reading routes. The equivalent mini static viewer is the primary comparator; actual full existing static, SSR and startup-prerender paths serve richer native docs and are contextual comparisons. Fixed-file servers serve Brotli when Chromium advertises it and cache public fixture resources for one hour. Actual existing SSR/hybrid return identity and private/no-store as implemented; their gzip/Brotli estimates are corresponding frozen bytes compressed offline, not actual server transport. The first local fixed-map adapter compressed at request time and redundantly calculated alternate compression sizes; this confounds absolute timing. We reran just the matched mini modes with [precompressed raw resources](precompressed.json) / [summary](precompressed-summary.json), generated outside timing, 24 fresh walks, exact same body totals. This is the stronger matched comparison. Local browser headless, shared host, no throttled network or device/hosting claim.

Body bytes are sums of actual successful server requests (no HTTP headers). Identity/gzip columns are counterfactual representation sizes over those same requests; Brotli was actually served. Warm second pass produces no new body requests for either equivalent mini viewer (static HTTP cache vs CSR in-memory validated page descriptors). No unbounded cache of all pages; this test has only the few explicit routes. An actual implementation would need memory bounds and publication generation identity.

| Base/corpus | Initial body: static → CSR identity | gzip | Brotli (actual) | Two-pass journey Brotli |
| --- | ---: | ---: | ---: | ---: |
| Historical root | 5,790→25,052 | 2,415→10,096 | 1,921→8,755 | 7,183→13,709 |
| Historical project | 5,886→25,196 | 2,420→10,110 | 1,929→8,771 | 7,205→13,731 |
| Locale root | 17,852→37,655 | 5,883→13,517 | 4,956→11,794 | 9,664→16,460 |
| Locale project | 17,884→37,719 | 5,893→13,536 | 5,022→11,803 | 9,747→16,496 |

Cold initial fetch count 2→5 (HTML, CSS versus shell, CSS, Lume runtime, viewer program and page data); total cached two-pass journey historical 5→8 requests, locale 3→6. Initial CSR costs 2.35–4.56× actual Brotli body; entire repeated journey costs 1.69–1.91×. Each saved receipt includes the full list of route HTML, payload, CSS and two JS asset sizes; the prototype repeats a shell per selected route so an exact host can return real 404 rather than blanket fallback, with payloads separately cacheable. No hidden static article. The full current static richer site's journey Brotli is 18,835 /18,871 historical, 18,493 /18,525 locale: CSR mini is smaller than this less comparable full site, while the equivalent mini static viewer beats both. Actual full SSR/hybrid identity journey body estimates on observed successful uncached requests are 176,238 /180,686 and 141,144 /141,480 bytes (22 historical or 14 locale requests). The bigger number reflects both richer output and no-store/identity server policy; not an inherent SSR/hybrid property. See raw per-request logs and CDP encoded lengths including headers.

| Base/corpus | Initial median ms static → CSR | Warm median ms static → CSR | Journey task-duration proxy seconds |
| --- | ---: | ---: | ---: |
| Historical root | 142→218 | 190→99 | .604→.387 |
| Historical project | 137→278 | 150→91 | .497→.438 |
| Locale root | 416→413 | 229→119 | .738→.537 |
| Locale project | 268→407 | 210→172 | .480→.627 |

Precompressed matched mini measurements, wall from navigation/click to verified article. Warm median pools 3 contexts × 4 or 2 navigations. CSR warm navigations are faster in these samples; initial slower on three of four, effectively tied on one. No claim of broad speed or CPU savings. Chrome CDP performance counters reset on each full document navigation: native journey task proxy sums sampled per-document counters to verified checkpoints; CSR uses cumulative delta within the one document. Different sampling boundaries, browser/layout/automation work and tiny sample prevent interpreting as pure renderer CPU. Script duration native zero by design, CSR ~.016–.033 seconds per tested journey. Final JS heap snapshots mini static ~7.35–15 MiB, CSR ~3.1–3.9 MiB; document replacement, retained browser history/BFCache, GC and process sharing make these non-comparable as retained app memory or peak heap. Raw snapshots available without causal claim.

## Correctness and decision

Both runs verify actual article text, heading IDs, links, language/direction and titles for every selected route. Actual keyboard navigation puts focus on the new heading; Back/Forward restore the verified reading, direct bookmark navigation finds the same heading ID (exact pixel scroll position not asserted), valid unknown route gets HTTP404. Four scoped Axe scans per run report no violations/incomplete results; no conformance claim. All 12 active-element, event-attribute and unsafe-script-URL payload mutations per run refuse and reveal no article; missing JS produces no article in CSR and leaves normal static reading intact. There is no general sanitizer guarantee for untrusted data, arbitrary size inputs or trusted demos; the example is an allowlisted inert subset using validated public input. CSP remains enforced; no external requests or unexpected console/page errors on the measured walks.

**No-go for a general Docs CSR flag now.** An embedded viewer's warm transition advantage is real enough to keep as a possible app-specific experiment, but it requires an additional serialized-content contract, routing/history/focus/cache/error/security maintenance, loses no-JS reading, adds significant first-load and journey bytes against equivalent static HTML, and lacks a confirmed adopter. Offline is not a reason to choose CSR: a static reader also has a viable bundled-file or cache path. For public docs, if later evidence shows repeated navigation is the actual friction, test HTML-first optional client navigation (the VitePress pattern) with native fallback and no new rendering engine; this is distinct from CSR-only first delivery. For a confirmed embedded app that cannot consume HTML, require explicit route whitelist, validated public generation, bounded descriptors/cache, no default browser renderer, an honest JS-required view and independent accessibility/security review. Keep auth/private content and live data separate at their real service boundary. Do not add a mode or package option until that adoption is demonstrated.

The approved Docs0.41.1 tarball remains byte-identical after the research: SHA256 `4129600c4e3a963f447a5eaa1693441df6d20423955cc70c75ebc82caf347b8e`. All previous default output claims still refer to the unchanged product.

[Actual warm offline controls](offline-controls.json): each equivalent mini viewer loads two selected pages online, then Chromium is set offline and revisits the first using the existing native/CSR link. All eight mode/mount combinations remain readable with zero requests to the local server. This is a warmed same-browser-session observation, not cold startup, browser restart, file://, service worker or native WebView support. The static browser cache already achieves the tested offline behavior, so it is not a CSR-only capability.

## Replay

Install the exact packed Docs0.41.1 in a disposable consumer, and prepare the existing [frozen full historical and localized inputs](../ssr-08-dogfood/README.md) with `benchmark/rendering-modes/prepare.mjs`. Browser/tool pins are as above. This probe uses the full generated static fixtures and corresponding source-only fixtures for the actual server API modes:

```sh
node benchmark/csr-viewer/probe.mjs WORK PACKAGE PLAYWRIGHT CHROME AXE > results.json
node benchmark/csr-viewer/summarize.mjs results.json WORK > summary.json
LUME_DOCS_CSR_MINI_ONLY=1 node benchmark/csr-viewer/probe.mjs WORK PACKAGE PLAYWRIGHT CHROME AXE > precompressed.json
node benchmark/csr-viewer/summarize.mjs precompressed.json WORK > precompressed-summary.json
LUME_DOCS_CSR_CONTROLS_ONLY=1 node benchmark/csr-viewer/probe.mjs WORK PACKAGE PLAYWRIGHT CHROME AXE > offline-controls.json
```

No pack/runtime/version change; the benchmark is excluded from the published artifact. No real upstream content files or generated site copies are committed, only scripts and measured receipts.
