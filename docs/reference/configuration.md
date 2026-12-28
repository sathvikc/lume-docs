# Configuration and publishing details

[Reference index](README.md) · [Quick start](../../content/guide/install.md)

## Configure

```js
// lume.config.mjs
export default {
  title: 'My package',
  source: 'docs',
  outDir: 'dist-docs',
  base: '/my-package/'
};
```

The CLI uses its defaults when `lume.config.mjs` is absent. If the file exists, give it a default export. If you declare `const config = { ... }`, add `export default config` so the CLI can read it.

Deploy the contents of `dist-docs` at your base path. For the domain root use `base: '/'`. Optional `siteUrl` is the full production URL ending at that base; it adds absolute canonical links to documents and redirect pages, and enables language alternates for eligible explicit translation groups. It does not change local navigation or preview URLs.

### Help search engines find published docs

Set the production URL and enable a sitemap when you are ready to deploy:

```js
base: '/my-package/',
siteUrl: 'https://example.com/my-package/',
sitemap: true
```

The build writes `sitemap.xml` next to `404.html`. It contains the same absolute URLs as the canonical links on indexable documentation pages, not search pages, redirects, downloads, assets or old collections marked `noindex: true`. Older versions keep their own canonical URLs and remain readable. No last-modified dates are guessed. `sitemap` defaults to false; if enabled, the build fails rather than emitting an empty or oversized sitemap (50,000 URLs, 50 MiB, each URL under 2,048 characters).

Publish the file with the site at your deployment base. You can submit its public URL to search engines yourself; Lume Docs makes no external requests. If you control the origin's `robots.txt`, you may add a Sitemap entry there. Lume Docs does not write that domain-wide file or promise indexing. `noindex` and sitemap exclusion do not make content private.

Use `index.md` or `README.md` as the homepage and directory index. Other Markdown files get a directory-style URL. File names use ASCII letters, digits, underscores, hyphens and periods. Navigation is automatic, ordered by route. Relative Markdown links resolve from the source file. Use `../` to reach a parent directory within the source tree. Links above the source root fail even if a file with the same name exists at the root. Lume Docs checks heading fragments. By default, heading IDs use the sanitizer's `user-content-` prefix in generated HTML. Local raster images and PDF/text downloads are supported.

`lume-docs check` validates without writing output. The generator rejects unsafe links, symlinks and overlapping paths, and only replaces builds that it previously marked as its own. Builds are exclusive per project. If an interrupted build leaves a lock, confirm no build is running before removing `.lume-build-lock/`. If a conflicting output appears during replacement, the previous site is preserved in a recovery directory named in the error. These checks protect ordinary project changes, not a hostile process modifying files during a build. Config is trusted executable JavaScript. Raw Markdown HTML is disabled except the [restricted disclosure pattern](navigation.md#keep-existing-routes) and [opt-in inline semantic pairs](authoring.md#optional-inline-semantics); fenced code is text. External links are not downloaded.

## Language and reading direction

`lang` sets the HTML language of documentation pages. It defaults to `en`. Lume Docs canonicalizes tags using `Intl.getCanonicalLocales`, such as `FR-ca` to `fr-CA`. `dir` accepts `ltr` or `rtl`; omit it to leave the HTML direction unspecified. This is an explicit setting, not automatic detection. Both options are independently inherited by collections and can be overridden.

Authors supply their own translated page titles, navigation labels, theme links, footer and content. Without a message dictionary, built-in English labels and search/error shells remain English; fallback navigation names inside non-English or RTL pages are language-marked. The search heading marks the author-supplied site or collection name with its language/direction and the query input uses `dir="auto"` on those pages. Code blocks on explicit RTL pages are marked LTR. For Japanese and other text without spaces, see the opt-in [word fallback](search.md).

## Interface messages

Set `messages` to a plain object of translated strings, either directly or imported from a separate JSON or JS file by the trusted config. Omit keys that are not translated; they fall back to the built-in English text. Supplied values are assumed to use the configured `lang` and `dir`. The frozen `defaultMessages` export is a complete list of keys and original strings (use it for reference, not as a spread into a partially translated dictionary).

| Area | Keys |
| --- | --- |
| Reading | `skip`, `search`, `source`, `browse`, `outline`, `documentation`, `siteLinks`, `pageLinks` |
| Versions and pager | `versions`, `languages`, `pager`, `introduction`, `previousPage`, `nextPage` |
| Copy buttons | `copyCode`, `codeCopied`, `copyFailed` |
| Footnotes | `footnotes`, `footnoteBack` |
| Callouts | `calloutNote`, `calloutTip`, `calloutImportant`, `calloutWarning`, `calloutCaution` |
| Search shell | `searchBack`, `searchTitle`, `searchHeading`, `searchHelp`, `searchVersionHelp`, `searchBodyHelp`, `searchBodyVersionHelp`, `searchInput`, `searchBodyInput`, `searchClear` |
| Search status | `searchCount`, `searchEmpty`, `searchBodyEmpty` |
| Generated error/redirect pages | `pageNotFound`, `pageMoved`, `continue`, `back`, `documentation`, `browse` |

`searchTitle`, `searchHeading`, `previousPage`, and `nextPage` require `{title}` exactly once; `searchCount` and `footnoteBack` require `{count}` exactly once (for a footnote, the reference number or repeated-reference number such as 1-2). All other values are literal plain text. Unknown keys, blank strings, control characters, values over 2,048 characters, non-data properties and other placeholders fail `check` or `build`. Text is escaped, not interpreted as HTML. No functions or translation runtime are required. The count template is not a plural-rules API; use a neutral label appropriate for the locale such as `{count} 件`. A translated dictionary does not change search matching or ranking rules. Translating the footnote heading changes its indexed text; footnote IDs and links stay the same. Untranslated generated footnote names are marked English/LTR, including the outline and search heading snippets.

A site dictionary applies to collections with the same normalized language and effective direction; a matching collection overrides individual keys. A different locale starts with its own dictionary and English fallback, not the other language's values. The entry collection supplies generated site-wide redirect/404 labels. Preview serves the generated 404 for valid missing local paths even without a message dictionary. The single nonlegacy 404 uses the entry collection’s messages, an entry-search link only when enabled, and labeled links to explicit collection entries. It is noindex, script-free and does not reflect the missing URL. The host must separately serve the generated fallback with HTTP 404; it is not a per-locale routing rule. Restart watched preview after changing an imported dictionary (config modules are not live-reloaded).

Generated English fallback leaves carry English/LTR metadata. On any non-English or RTL page, an untranslated landmark name points to a language-marked hidden label instead of assigning English to the navigation container. The search client updates the live result count/empty state with the selected text's language and direction. Browser title text cannot mark individual spans; supply `searchTitle` for a fully translated search title. Assistive-technology pronunciation and RTL visual layout must still be tested. No automatic translation, inferred locale routing or WCAG certification.

To provide language choices, use ordinary validated `theme.links` entries with optional `lang`, `dir`, and native script text. An explicit `lang` also supplies the link's `hreflang` (the intended destination language); a link to the current page gets `aria-current="page"`. The links can point to collection entries without changing version navigation or assuming filenames in two languages correspond. See the [configuration guide](../../content/reference.md#docs-in-another-language).


### Link translated pages

Set the site-level `translations` option when you already have corresponding translated pages in separate collections:

```js
collections: [
  { label: 'English', source: 'en', entry: '/en/', lang: 'en', versioned: false },
  { label: 'العربية', source: 'ar', entry: '/ar/', lang: 'ar', dir: 'rtl',
    versioned: false, messages: { languages: 'اللغات' } }
],
translations: [
  ['/en/', '/ar/'],
  ['/en/installation/', '/ar/setup/']
]
```

Each group has at least two distinct exact, generated directory-style page routes from different normalized language tags. Use routes before the site's deployment base. A route may appear in only one group. Wrong case, missing pages, redirects, search routes, query strings and fragments fail validation. The generator does not infer equivalence from filenames, labels or URL structure; editors are responsible for the correspondence. A page outside these groups has no generated language navigation. The links are reciprocal, with the configured collection label, explicit `lang`, `dir`, `hreflang` and `aria-current="page"` on the current choice. They work without JavaScript. Groups of two or three show direct links. Four or more show a native expandable control labeled with the current collection and `messages.languages`. Open and close it with Enter or Space, then Tab through ordinary links. The list expands within the page, not over the article. On pages with both language and version disclosures, current browsers can keep only one open; both remain in flow if the browser does not support native exclusive disclosure groups. No keyboard menu script is required.

With `translations` enabled, the independent version menu only includes versioned collections with the current normalized language tag. Existing same-file matching and introduction fallback within that language stay unchanged. Group translated pages from the same release yourself; the generator cannot check release equivalence. Unversioned collections still do not appear in the version menu. Omit `translations` for existing version-navigation behavior.

### Publish translated pages

Set the existing `siteUrl` to the absolute production URL ending at your deployment base. Each explicit translation group with at least two eligible indexable members gets an identical set of absolute self-inclusive `<link rel="alternate" hreflang="...">` tags in its HTML heads. Each page keeps its own canonical URL. For example, `siteUrl: 'https://docs.example.com/project/'` and `base: '/project/'` produce links to `https://docs.example.com/project/en/installation/` and the other mapped routes.

Only mapped pages without `noindex: true` and with a simple normalized language tag (two-letter language, optional script, optional two-letter region, such as `en`, `fr-CA` or `zh-Hant-TW`) participate. Valid broader language tags such as `es-419` and tags with locale extensions remain in the document language and visible language links, but are not used for head alternates. The shape check is not a registry of assigned or search-engine-supported codes; select supported language and region codes yourself. Tags are never shortened or guessed. If fewer than two eligible translations remain, no head alternates are emitted.

Archived collections marked `noindex: true`, unmapped pages, search, redirects and errors do not emit alternate heads; visible navigation is unaffected. Explicit groups determine equivalence, so keep each release's translations in its own group. No language chooser is guessed as `x-default`. The optional sitemap retains its existing canonical indexable URL list rather than duplicating the head annotations. This follows [Google's localized-page guidance](https://developers.google.com/search/docs/specialty/international/localized-versions); it does not guarantee crawling, indexing or search position.

Use `theme.links` for always-present language homepage links if desired. This feature has no browser-language detection, remembered preference, translation content fallback, automatic section/fragment or query preservation, or automatic version matching.
