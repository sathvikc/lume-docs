# Reader color preference: defer a public option

## Decision

Keep the existing system color scheme and native paired-logo behavior. A separate reader-controlled System/Light/Dark option is feasible with Lume.js, but the tested general-purpose version is not yet ready to ship. A manual selection must respect the site's existing author colors, paired logo and trusted-demo page protections. A reader should not have to fix inconsistent pages or lose branding when changing the theme.

The prototype works for normal reading and search. However, existing custom colors are lost unless authors adapt their palettes, a saved alternate logo is fetched late even with an early color bootstrap, and current strict demo pages reject the additional scripts. These are real integration issues, not a reason to weaken the CSP or add an option whose behavior varies by page.

## Existing designs

- [Starlight overrides](https://starlight.astro.build/reference/overrides/) describe its separate ThemeProvider head script and header ThemeSelect. [VitePress appearance](https://vitepress.dev/reference/site-config#appearance) distinguishes user toggling from force-auto (system-only).
- [Lume.js main d1cb63c](https://github.com/sathvikc/lume-js/blob/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd/site/templates/components.js) already uses a native select and real Lume state. Its [client code](https://github.com/sathvikc/lume-js/blob/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd/site/client/main.js) persists the preference and synchronizes a root attribute. Its [stylesheet](https://github.com/sathvikc/lume-js/blob/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd/site/styles/site.css) explicitly accounts for that attribute in dark/light rules.
- The current [Lume SSR site at 90163fe](https://github.com/sathvikc/lume-ssr/blob/90163fe6b2fd37362644a5e37f6983fd47c8a0a6/site/theme.css) and [Lume Docs own site](../../site/theme.css) use OS media queries today. Those styles need no adaptation for system-only mode; they do not themselves recognize a manual root attribute.
- [Web Storage](https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API) is origin-scoped and synchronous; [localStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage) may throw. Use only a three-value allowlist and a mount-base-specific key to avoid accidental cross-site preference bleed on one origin. This is not origin-level isolation from other same-origin scripts.
- CSS [prefers-color-scheme](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/%40media/prefers-color-scheme) follows browser preference, and [color-scheme](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/color-scheme) affects native UI. The modern [light-dark()](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/color_value/light-dark) function may make a future opt-in custom palette simpler, but it does not automatically rewrite existing media-query rules or native picture source conditions.

## Reproducible prototype

The files here are excluded from the npm package. This is a local research wrapper over actual installed 0.42.0 output, not a deployed plugin, supported author extension or product option. It does not open raw Markdown HTML or make a new executable config setting. All HTML served from the original package is generated through its genuine Lume SSR renderer; only the local wrapper adds reviewed proof markup/scripts. On the subpath the wrapper fetches actual request-time HTML (and selected prerendered Quick start) from installed serve and checks exact equality before injecting proof markup. Root is the static build.

The actual 17-page own site is built twice using the installed package, separate root and project bases, paired real Starlight raster artwork from the [prior logo benchmark](../theme-logo-pair/README.md#pinned-artwork-and-reproduction), identical own CSS. The subpath adds controlled Arabic/RTL metadata but retains English article text; it is not a translation. Keep the source artwork/screenshots private and respect applicable licensing. The root and project outputs each have 33 files, no generator source modified.

```sh
node benchmark/manual-color-preference/probe.mjs . INSTALLED_LUME_DOCS LIGHT_PNG DARK_PNG EMPTY_WORK_DIR PLAYWRIGHT_ENTRY CHROME_BIN
```

Node 24.24.0, Chromium headless shell 156.0.8078.4 sandbox enabled, Playwright 1.64.1, actual vendored Lume.js 2.8.0 seven-export bundle. The native select uses Lume.state/bindDom/watch; localStorage, document root attribute, native picture media and history event listeners are platform adapters. Three experiment variants: deferred control with default override palette; deferred control with actual own-site matching explicit palettes; early root attribute adapter with matching palettes. The head adapter is inserted after any existing CSP meta; no CSP policy is modified. The first harness iteration accidentally selected the script element as the Lume binding root, then was corrected to target the actual UI div and replayed, with successful final evidence.

## What actually happened

24 contexts crossing two mounts, both OS modes, JS on/off and all three prototype variants. JS-off no controls and correct OS artwork. JS-on native keyboard select, reload, Back/Forward, search and site-base isolation work; explicit mode remains when OS changes, System follows OS changes. Scope-specific Lume binding does not interfere with the existing search. The root control was tested at 320px LTR, the subpath at 1280px controlled RTL; the delayed-cold cases additionally test RTL at 320px with measured document width 320. No claim about physical iPhone, WebKit, screen reader, arbitrary CSS or complete WCAG conformity.

- Without explicit author CSS adaptation, the own theme's teal accent (#14695e/#86dfca) changes to the default generator blue (#155e75/#68d3eb) whenever a manual mode is selected. Adapting the two exact existing color palettes restores it. Arbitrary custom CSS is not covered.
- The existing trusted-demo parent CSP blocks the added local scripts in all 12 JS-enabled context journeys (two errors for deferred, three for early; original iframe counter works). In the independently strengthened replay, an explicit preference opposite to the active OS was saved and verified immediately before entering the demo, yet the page still used the OS palette and corresponding logo, with the control hidden. Author-approved known script hashes plus SRI could be evaluated separately; allowing every self script or inserting scripts before the CSP is not acceptable.
- Eight cold tests with a deliberately delayed control response (900ms), stored Dark and OS Light show the late variants use the light page first, then dark. The early adapter gives a dark background at the first observed readable article state, but still shows the light raster first; screenshots show dark text of the original artwork nearly invisible until the correct logo loads. When the hidden control appears it also shifts the header/article. Both artwork files transfer (15,503B); only 6,612B are needed for the desired dark logo. The screenshots are observed page states, not precise first-paint or CLS metrics. There is no zero-flash claim.
- Storage-denied and invalid stored strings safely fall back to System. Selection works only in that document when storage is denied. With deferred client denied, controls stay hidden and OS fallback works. Crucially, with the early adapter present but client denied, stored Light and OS Dark leave a Light palette plus the dark OS logo and no way to correct it. This is a real permanent mismatch in that failure case, not just a loading flash.

### Cost

| Reading page variant | Added raw JS/CSS | Sum gzip | Sum Brotli |
| --- | ---: | ---: | ---: |
| Existing system-only reading | 0 | 0 | 0 |
| Deferred control + default palette | 15,307 | 6,541 | 5,825 |
| Deferred + adapted palette | 15,625 | 6,736 | 5,988 |
| Early + adapted palette | 16,040 | 7,030 | 6,224 |

These are individually compressed file sizes using Node defaults, including the real shared Lume.js runtime, not actual compressed HTTP transfers. Already-enhanced search pages reuse the shared runtime. Normal script-free reading pages would become enhanced only with opt-in.

Actual identity HTTP resource timing for both mounts, cacheable static-host simulation (not the product serve cache policy), persisted Dark/OS Light:

| Reading page | Cold JS/CSS/PNG response bodies | Cold browser transferSize (includes headers) | Warm same-site revisit transferSize |
| --- | ---: | ---: | ---: |
| System-only | 20,086 | 20,986 | 0 |
| Deferred + adapted | 42,323 | 44,723 | 0 |
| Early + adapted | 42,738 | 45,438 | 0 |

The warm zero refers only to same-origin page resource cache reuse, not HTML navigation, CPU, startup, memory or offline behavior; actual serve intentionally uses no-store. The initial generated builds were 33 files each (355,389B root and 373,434B RTL subpath); one ordered build per mount is not a speed benchmark. No extra output/runtime by default because none of this ships.

## Revisit when needed

A future explicit per-site opt-in could require a documented custom-theme token/selector contract and use the existing shared Lume.js state/selection. Keep static system markup, no controls when JS is unavailable, scoped local preference and safe invalid-value fallback. Before accepting the API, settle consistent reader preference across trusted demo/search/collections, CSS custom light/dark contract, native picture selection on saved preference and blocked enhancements, localized control labels and compact mobile layout. Compare native HTML/CSS-only system fallback and older browsers. Do not add a generalized theme runtime just to imitate competitors. No runtime edits or version bump recommended now.

See results.json for the original raw browser/resource/state/screenshot observations, retained byte-for-byte from [bf6e7f5](https://github.com/sathvikc/lume-docs/tree/bf6e7f513176434f5e5a69dca0cc35296322090e/benchmark/manual-color-preference). The original readiness check accepted an empty `currentSrc` while an image was still loading, and the demo visit followed a System selection. The current probe requires a nonempty matching image source when a logo is present and saves/verifies the opposite-OS choice before the demo. It also records the explicit stored value and active OS. An independent full browser replay with these stricter image and demo assertions completed all 24 preference contexts, 8 delayed loads, 4 safeguards and 6 cache journeys: all 12 selected image states were nonempty and correct, all 12 demos fell back to the active OS palette/logo with no visible control or root override, CSP counts remained 2/2/3 by variant, the original counter still worked, cold resource-body sums remained 20,086/42,323/42,738 bytes and warm resource transfer remained zero. The independent raw corrected receipt was unavailable when the cloud executor disconnected; this is a separately verified result summary, not a replacement raw receipt. The strengthened repository probe (including the extra receipt fields) was not rerun after the disconnection. The unchanged package is verified separately; older corpus and watch timing were not freshly measured for this research-only wrapper.
