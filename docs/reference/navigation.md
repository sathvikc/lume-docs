# Navigation and versioning details

[Reference index](README.md) · [Quick start](../../content/guide/install.md)

## Keep existing routes

For an existing site, choose ordered navigation sections, with each Markdown file listed once:

```js
entry: '/docs/',
headingIds: 'github',
navigation: [{
  title: 'Getting started',
  pages: [
    { file: 'docs/README.md', route: '/docs/', title: 'Introduction' },
    { file: 'docs/install.md', route: '/docs/install/', title: 'Install' }
  ]
}],
redirects: { '/old-install/': '/docs/install/' }
```

Groups can contain pages or more groups (up to eight group levels). A page only needs its Markdown filename when its generated route and page title are fine. For example:

```js
navigation: [{
  title: 'Reference',
  pages: [
    { file: 'reference/index.md' },
    { title: 'Default Theme', pages: [{ file: 'reference/sidebar.md' }] }
  ]
}]
```

The current page's groups open automatically. Set `open: true` on a group to start it open on other pages as well. Pager order follows the nested list from top to bottom. Navigation still lists each page exactly once.

Routes and redirect targets must be local directory-style paths, and redirects cannot overwrite pages or point to missing sections. The default heading IDs use the sanitizer's prefix. Choose `github` only to preserve existing heading fragments; arbitrary HTML and other IDs are still sanitized. The built-in optional copy controls do not look up heading-named globals. If you have your own custom scripts, keep the default mode to avoid heading names conflicting with browser globals.

When splitting a long imported document, repeated headings may restart their suffixes. A navigation page in `github` mode can explicitly preserve an old public fragment with `headingOverrides: { added: 'added-8' }`. Use the ID that would be generated for that page as the key, and the old ID as the value. IDs in this mapping must be nonempty ASCII letters, digits, `_` or `-`; reserved footnote IDs, missing keys and duplicate resulting IDs fail. The heading text remains unchanged. Links use the final preserved ID. The option does not authorize raw HTML or change the default sanitizer mode.

### Preserve old and current heading fragments together

```js
headingAliases: {
  'guides/usage.md': {
    'old-heading': 'current-heading',
    'even-older-heading': 'current-heading'
  }
}
```

Place this option in the single-source config or the specific collection, not in a navigation page or shared across collections. It is independent of explicit or directory navigation. Use exact source-relative Markdown filenames. Each mapping is an old source slug to the current generated heading slug (after any `headingOverrides` replacement). Multiple old IDs can point to the same heading. The old fragment stays a native empty target at that heading, not a second heading, outline or search entry.

Configure aliases with unprefixed, decoded slugs. With `headingIds: 'safe'`, a source link can use `#old-heading` or the exact emitted alias fragment `#user-content-old-heading`. The same rule applies to canonical headings. Source slug lookup has priority if both spellings refer to different targets on the destination page. Fragment links accept percent encoding once. In `github` mode the source link and emitted alias fragment both use `#old-heading`. To move between heading modes, review existing public bookmarks separately. Use the actual **emitted** fragment for redirect destinations.

Slugs support letters, Unicode marks and numbers, underscores and hyphens (up to 256 UTF-16 code units). Empty mappings, missing files or headings, old/current identity, chains, cycles, duplicate or existing IDs, and generator-reserved IDs fail. Footnote label and sanitizer-prefixed names, generated content/landmark names, HTML, whitespace, percent escapes and arbitrary punctuation are not alias slugs. A target must be an actual final Markdown heading, not a footnote label, raw HTML, generated landmark or another alias. Existing heading text, canonical ID, footnotes, version boundaries and checked links are unchanged. There is no automatic old-ID discovery or raw HTML opt-in.

For renamed files, keep the old route using `redirects`. A route-only redirect forwards the incoming fragment with JavaScript; a configured fragment is a script-free destination. The tested no-JavaScript browser did not carry incoming fragments through route-only redirects, so use an explicit fixed fragment where that is appropriate. This does not route distinct old fragments to different pages. For real same-origin HTTP redirects, see the [optional host-rule recipe](http-redirects.md); those inherit an incoming fragment when the destination has none.

If you are migrating a single-page documentation site, add `legacySpa: true` at the site level. The homepage and generated `404.html` resolve old `#/path#heading` bookmarks and `?_r=/path` fallbacks using the actual page routes and explicit `redirects` above. An explicit two-segment redirect such as `/docs/old/` also handles a stale child URL like `/docs/old/removed/`. The exact route wins if it still exists. A configured redirect fragment wins over an incoming bookmark fragment, including on direct directory redirects with this option enabled. Otherwise the bookmark is kept. Unknown routes stay on the fallback page. The earlier path's query string is not forwarded.

The option defaults to false. It does not add JavaScript to other document pages or make a fallback a searchable or sitemap-listed document. If no homepage exists, a small fallback homepage offers a link to `entry`; do not also reserve `/` as a redirect. With JavaScript disabled, the original homepage or the fallback entry link still works, but the browser cannot resolve hash routes. For missing paths on a static host, configure its custom `404.html` behavior to serve the file at the requested URL. The loopback preview does this automatically for valid local requests. No arbitrary URL targets, encoded path separators, malformed encodings or traversal are accepted.

Native Markdown disclosures support the exact paired `<details>` / `<summary>Plain text</summary>` block with Markdown children and `</details>`; arbitrary HTML, attributes and nested raw disclosures are not enabled. A terminal marked Lume.js navigation footer is omitted when the navigation manifest supplies reading order.

See the [real Lume.js migration example](../../examples/lume-js-docs/README.md). It builds all ten pinned documentation versions; it is not yet a full website replacement.

## Build multiple documentation versions

Use one collection per independent source snapshot. A build produces one site and one set of redirects. Each collection has its own directory, entry route, navigation and optional pinned GitHub source.

```js
export default {
  title: 'My library',
  entry: '/docs/',
  collections: [
    { label: '2.0 (latest)', source: 'content/latest', entry: '/docs/' },
    { label: '1.0', source: 'content/v1', entry: '/docs/1.0/', noindex: true }
  ]
};
```

When no explicit navigation is supplied, each collection's Markdown routes are relative to its entry. Use the manifest format above for existing paths. Relative links stay in the current collection; a link starting with a site route may point to another collection. The version chooser follows the same source pathname in another version, or labels its introduction as the fallback if that page does not exist. No browser JavaScript is needed. Collection directories may not overlap; routes must stay under their own entry. Assets are copied into each collection's own `_assets/` directory. Set `noindex` for versions you do not want indexed by search engines.

For a site-wide page such as a release catalogue, add an ordinary collection with `versioned: false`. It uses the same Markdown renderer and route checks, but neither appears in the documentation version chooser nor shows the chooser on its own pages. Ordinary collections are versioned by default. Use `theme.links` to expose the landing page in the header.

```js
{ label: 'Site pages', source: 'content/versions', entry: '/versions/',
  versioned: false, search: false }
```

This is independent of indexing and search: the catalogue can appear in the sitemap even though it does not represent a documentation version.

For an audited historical broken link, set an explicit `unavailableLinks: [{ file: 'docs/README.md', href: 'missing.md' }]` in its pinned `githubSource` collection. Lume Docs displays the link text with a "not available in this version" note and reports the exact source commit. The default is still to fail on broken links. Unused exceptions also fail, so an updated source cannot silently retain stale waivers.

## Generated directory groups

Use a group with `directory` instead of `pages`:

```js
navigation: [
    { title: 'Start', pages: [{ file: 'index.md' }] },
    { title: 'API reference', directory: 'reference', open: true }
]
```

The directory is relative to the collection's source, without a trailing slash; `'.'` means its root. Generate only from existing, nonempty Markdown directories. Routes follow the normal filename and collection rules. Within every folder, index/README comes first, then direct Markdown files in case-sensitive filename order, then nested folder groups in that order. Child labels replace hyphens/underscores with spaces and capitalize the first character; the current page's ancestors open as usual. To choose different labels, custom routes, order or per-page options, use explicit groups.

Generated groups can be nested inside explicit groups. A group cannot combine `directory` and `pages`. Every Markdown page still belongs to exactly one group; duplicates, overlaps, uncovered pages, escaping directories, route collisions, and more than eight group levels fail validation. Assets and ignored hidden entries do not become pages. Draft content is still refused when frontmatter is enabled; a new valid Markdown page in a generated group will be included in the next build. No JavaScript is added.

## Explicit correspondence across versions

`versionTopics` is an optional site-level list of route groups for a versioned collection site. Every group contains at least two distinct actual page routes, excluding the deployment base, and may contain at most one page in each versioned collection. All members use the same normalized language. Historical `noindex` pages are allowed; redirects, nonexistent pages, search routes and non-versioned collections are not. A route may appear in only one topic group. Invalid mappings fail check/build before replacing existing output.

A mapped topic's version links use its explicit members, including the current page. Unlisted versions use their introduction rather than guessing from source names. Unmapped pages keep the existing source-filename match unless the candidate is explicitly mapped to a different topic; in that case they also use the introduction. The group changes only version-picker links, not redirects, page routes, heading fragments, content, search or translation associations. Existing version-picker visibility and same-language filtering when `translations` is configured stay unchanged. Translation groups are independent (same topic in different languages); a route may be in one translation group and one version-topic group. No script or new theme widget is required.
