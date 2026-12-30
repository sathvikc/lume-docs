---
title: Release notes
description: What changed in each version of Lume Docs.
---

Lume Docs 0.45.0 is the first version published to npm. Every earlier version was a development milestone that was never published; their notes stay here so you can see when each feature arrived.

## 0.45.0

- First npm release: install with `npm install -D lume-docs`.
- The optional HTTP redirect export recipe now works when Lume Docs is installed through a symlink (pnpm or `npm link`); before, it printed nothing and exited without an error.
- The npm package no longer includes the design history (`docs/design`); it stays in the repository and the shipped reference links to it on GitHub.
- Plain `.markdown` files now work alongside `.md`. Keep your original filenames and relative links; both suffixes share the same parser, routes and validation.

## 0.44.14 (development)

- Headings inside generated footnotes stay in their notes instead of becoming the document title. Navigation, outlines and search now lead to the correct heading.

## 0.44.13 (development)

- A footnote referenced in the first Markdown heading no longer breaks the build. Its native reference and return link work, while page names and search use the plain title without the footnote number.

## 0.44.12 (development)

- Generated footnote headings and return-link names can be translated with `messages.footnotes` and `messages.footnoteBack`. English fallbacks carry English language metadata; footnote links and bookmarks stay the same.

## 0.44.11 (development)

- Markdown task checkboxes now expose accessible names from the adjacent item text, including meaningful image alternatives. They remain read-only and require no JavaScript or configuration change.

## 0.44.10 (development)

- Body search now finds the text introducing nested lists as well as their items. A match stays in its authored paragraph or list block. No configuration change is needed.

## 0.44.9 (development)

- Body search now links to the correct heading when it is inside a Markdown list. Title search and fenced code handling are unchanged. No configuration change is needed.

## 0.44.8 (development)

- Use the exact approved Lume SSR 0.11.2 renderer and async helper. Existing static and request-time document output are unchanged; no new browser JavaScript.

## 0.44.7 (development)

- Output collision checks use indexed paths instead of scanning every previously reserved file. In a local one-page, 10,000-asset fixture, median check time fell 63.9% and build time 18.5%; the real 403-documentation-page build was nearly unchanged. Existing errors and generated files are unchanged.

## 0.44.6 (development)

- Local preview, watched preview and serve now return the correct content type for supported assets with uppercase or mixed-case file suffixes, such as `diagram.PNG` or `manual.PDF`. File URLs and generated output are unchanged.

## 0.44.5 (development)

- The CLI rejects unexpected arguments before loading configuration or writing files. Use `init` and `build` without arguments, or `check --all-links` for grouped diagnostics. Preview and serve accept decimal port numbers.

## 0.44.4 (development)

- Markdown links can reuse exact heading fragments copied from pages built with safe heading IDs, including Unicode headings, an authored “Footnote label” heading, and explicit aliases. Ordinary source slugs take precedence. No configuration change is needed.

## 0.44.3 (development)

- `check`, `build`, `preview`, and `serve` now report a missing default export in `lume.config.mjs`. If your file only defines a named `config` export, add `export default config`.

## 0.44.2 (development)

- Table body cells can wrap long words on narrow screens, reducing clipped links when you tab through a table. Wide tables still scroll within the page. No configuration change is needed.

## 0.44.1 (development)

- Source inspection now flags omitted conventional uppercase relative legal-file links such as `LICENSE` and `NOTICE`, including when they have no extension.

## 0.44.0 (development)

- Set `theme.favicon` to a local PNG or ICO to add a browser-tab icon to reading pages at any deployment base. Collections can inherit, replace or omit the icon.

## 0.43.0 (development)

- Arabic `body-words` search can find marked prose from unmarked queries after existing lookup returns no results. Other languages and search modes keep their previous behavior.

## 0.42.0 (development)

- Set `theme.logo` to `{ light, dark }` for separate raster artwork that follows the browser color preference. Single logos still work and no JavaScript is added.

## 0.41.1 (development)

- Adopt the exact Lume SSR 0.8.0 renderer release; the responsive default viewport and existing browser interaction stay unchanged.

## 0.41.0 (development)

- The local server API can prerender explicitly selected reading routes at startup. Other routes still render on request; static build remains the default.

## 0.40.1 (development)

- Request-time serving now accepts existing generated routes such as `/foo./` from `foo..md`, while still rejecting hidden and traversal paths.

## 0.40.0 (development)

- Optional `serve` renders the same validated documentation on request over loopback, without writing static output. Static build and preview are still the defaults.

## 0.39.2 (development)

- Search, code copy and the interactive counter use a smaller shared Lume.js bundle. Ordinary pages and search ranking are unchanged.

## 0.39.1 (development)

- Search explicitly watches its query state to avoid redundant reactive list updates and loop-guard console errors. Ranking and the static fallback are unchanged.

## 0.39.0 (development)

- Local search, optional code copy and the site’s interactive counter now use Lume.js 2.8.0. Ordinary reading pages stay script-free; enhanced pages load the pinned shared runtime.

## 0.38.2 (development)

- Use Lume SSR 0.7.2 for static document generation, including native language direction attributes. No new browser JavaScript or configuration.

## 0.38.1 (development)

- Search now restores the query and matching results when you return from a result using browser Back, without adding it to the URL or making a network request.

## 0.38.0 (development)

- `check --all-links` reports multiple broken or unsafe links in one read-only pass. The default check and build still stop at the first error.

## 0.37.0

- Optional [version topic groups](guide/versions.md#keep-a-renamed-topic-connected) keep the version picker on the same documented topic after a source rename. Unconfigured sites remain unchanged.

## 0.36.0

- Opt-in bare keyboard, subscript and superscript tags preserve their meaning in ordinary Markdown without enabling arbitrary HTML. Existing sites are unchanged unless enabled.

## 0.35.2

- Watched preview reuses unchanged plain Markdown parsing on larger sites. Every rebuild still validates links and stages the full output. No setup change.

## 0.35.1

- The version picker opens in the page rather than covering navigation. Keyboard users can see where focus moves, even with JavaScript disabled. Custom themes can still style the native disclosure.

## 0.35.0

- Optional build-time code tokenization with safe text/class spans and a pinned Shiki recipe. Defaults and browser JavaScript remain unchanged.
- [Optional host HTTP redirect recipe](https://github.com/sathvikc/lume-docs/blob/main/docs/reference/http-redirects.md) preserves incoming bookmarks on real same-origin redirects; use only on hosts with redirect support. Existing static fallback pages stay intact.

## 0.34.0

- Watched preview automatically reloads ordinary open reading pages after successful rebuilds. Failed builds keep the last valid site; strict-CSP pages and browsers without JavaScript still use manual refresh. The reload helper is never written to generated site files.

## 0.33.1

- Code-copy controls require native visibility checks and suppress delayed status updates when the code or button becomes hidden. Unsupported browsers keep manual selection.

## 0.33.0

- [Optional code-copy buttons](guide/theme.md#optional-copy-buttons) copy the exact rendered fence on a direct activation, with localized status and manual-selection fallback. Off by default; ordinary output remains script-free unless explicitly enabled.

## 0.32.3

- [Recover from missing pages](guide/preview.md#help-readers-recover-from-a-missing-page) with entry, optional search and collection links. Normal local preview returns the generated 404 instead of a dead end; invalid requests retain the fixed safe response. Legacy mode is unchanged.

## 0.32.2

- [Print documentation pages](guide/theme.md#print-a-documentation-page) without clipped long code, distracting navigation or unreadable dark-mode text on paper. On-screen styles stay unchanged.

## 0.32.1

- Correct configuration types for inherited collection options and explicit undefined values that the runtime already accepts. Runtime validation and output are unchanged.

## 0.32.0

- [Configuration types](reference/api.md#editor-checks-without-changing-your-build) help JavaScript and TypeScript editors catch incorrect option names and shapes. The config loader and generated site behavior stay the same.

## 0.31.1

- [Broken link errors](reference/cli.md#fix-broken-links) identify the source usage line and column and explain what failed. Existing validation and generated pages are unchanged.

## 0.31.0

- Keep [old heading bookmarks](guide/navigation.md#keep-old-heading-bookmarks) when renaming headings. Explicit aliases preserve both old and current fragments without scripts or changes to search, navigation or other versions.

## 0.30.0

- With a production `siteUrl` and explicit [translations](reference.md#docs-in-another-language), add reciprocal absolute language alternate links for indexable mapped pages. Keep canonicals, sitemap and visible language navigation unchanged.

## 0.29.0

- Keep the header compact on pages with four or more [language choices](reference.md#docs-in-another-language). A native expandable list shows the current language; two or three choices stay directly visible. No JavaScript or new setting.

## 0.28.0

- [Link equivalent translated pages](reference.md#docs-in-another-language) with explicit route groups. The header offers native language choices without guessing a destination or sending readers to another language’s homepage. Version choices stay in the current language when enabled.

## 0.27.2

- Keep narrow documentation layouts within the viewport even when a custom theme changes alignment. Long code and wide tables still scroll in their own keyboard-accessible areas.

## 0.27.1

- Fix RTL version-menu alignment and grouped navigation indentation. Real Chrome checks at narrow and desktop widths verify that the menu stays within the viewport and long code scrolls locally.

## 0.27.0

- [Link a code example to its source file](guide/writing.md#keep-code-examples-in-sync) or a named region. Watched preview updates it when the source changes; no source execution or new client script.

## 0.26.0

- [Generate navigation from a directory](guide/navigation.md#generate-navigation-from-folders). Add pages without updating a long list by hand; existing navigation and routes are unchanged.

## 0.25.1

- Keep an untranslated search interface English while marking the collection or site name with its own language/direction and using automatic query direction for non-English or RTL documentation.

## 0.25.0

- [Interface messages](reference.md#docs-in-another-language) accept small JSON or JS dictionaries with English fallback, including search status, accessible navigation names and version/callout labels.
- Explicit language links support native-script labels and destination language metadata. Default accessibility markup and light/dark contrast have regression tests; no automatic translations or certification.

## 0.24.0

- Opt-in [word fallback](guide/search.md#search-without-spaces) helps find Japanese documentation when a literal body search has no results. Existing search modes are unchanged.

## 0.23.1

- Preserve the language and direction of generated English labels in translated or RTL documentation, without relabeling authored content.

## 0.23.0

- Set the [language and reading direction](reference.md#docs-in-another-language) of documentation pages and collections. Search results keep their language; translated content, UI language and full RTL styling remain the author's responsibility.

## 0.22.0

- Opt-in `callouts: true` turns GitHub-style notes, tips and warnings into accessible labeled blocks without executing any content. Existing blockquotes remain unchanged unless enabled. See [writing pages](guide/writing.md#optional-callouts).

## 0.21.0

- Shorter onboarding and focused reference pages; no runtime or configuration changes.
- Optional body search indexes sanitized prose with title/heading priority, no additional network requests and a static no-JavaScript link list.
- The simpler title search remains unchanged. Body search adds transfer size and does not provide typo correction or semantic search.
- This documentation site uses the generator itself and opts into body search.

## 0.20.x

- Validated per-page edit, feedback and related-resource links via `theme.pageLinks`.
- Exact title and heading matches receive priority in local search.
- A separate current-release Lume.js 2.8 smoke fixture preserves older benchmark inputs.

## 0.18–0.19

- Opt-in reviewed runnable examples and inert source downloads.
- Read-only source inventory reports migration and compatibility issues without executing a config.
- Selected external MkDocs and Docusaurus sources tested; MDX remains unsupported.

## Earlier milestones

- Version collections, route and heading compatibility, checked redirects and legacy SPA migration.
- Light/dark theme controls, nested navigation, landing-page layouts and local title search.
- Watched preview with last-good output recovery, optional canonical URLs and sitemap.

For complete engineering decisions and reproducible evidence, consult the [decision history](https://github.com/sathvikc/lume-docs/blob/main/docs/design/DECISIONS.md) and [adoption checks](https://github.com/sathvikc/lume-docs/blob/main/docs/design/ADOPTERS.md). These records remain outside the site content and search index.
