# Lume Docs

Build a static documentation site from Markdown. No framework or browser JavaScript is needed to read the result.

## Try it

This package is not published yet. Run the first two commands in this checkout. Then switch to the project where you want to write docs.

```sh
npm ci
tarball="$PWD/$(npm pack --silent)"
cd /path/to/your-project
npm install -D "$tarball"
npx lume-docs init
npx lume-docs build
npx lume-docs preview
```

Open the printed local URL. For editing, run `npx lume-docs preview --watch` instead; it builds once and rebuilds when content or configured theme assets change. Refresh the browser after the terminal reports a successful rebuild. Broken links or invalid files leave the last valid site available, with an error in the terminal; correcting the file triggers another build. When another build temporarily holds the output lock, watch retries automatically with an increasing delay capped at four seconds; invalid content is retried only after a new edit. The watcher refuses to traverse symlinked source or asset ancestors. Like the build checks, this is not protection against a hostile local process replacing files between checks. If you change configuration (or its imported modules), restart preview. Both modes listen only on loopback; an optional port can appear before or after `--watch`. The watch mode writes the same owned output as `build`; it does not publish anything or treat pages as drafts. Do not deploy that directory while editing unpublished material. For a draft branch, keep its worktree and output separate from the published checkout.

For documentation imported from other generators, add `frontmatter: true` to the site config (or a collection). Put `---` on the first line and close the YAML block with another `---` line. Both delimiters allow trailing spaces or tabs. The block supplies plain text `title` and `description`. The title becomes the visible heading, tab title and default navigation label. An explicit navigation label still wins. Existing Markdown behavior is unchanged unless enabled. Each collection inherits the site setting when omitted or null. Use `frontmatter: false` to turn it off for a collection. The generator ignores unknown keys and rejects malformed YAML, explicit tags, aliases and drafts. Routes, ordering and draft workflow remain explicit and separate. See [real adopter checks](docs/design/ADOPTERS.md).

## Optional landing pages

Enable `frontmatter: true` and set `layout: home` on a Markdown page
(including a collection's entry page). The normal header, version chooser,
search link, and browsable documentation stay available. The landing page
has a wider content area instead of the article sidebars and pager.

```yaml
---
layout: home
title: My package
description: Build something useful.
hero:
  tagline: A small tool for everyday tasks.
  actions:
    - text: Get started
      link: guide/setup.md
    - text: GitHub
      link: https://github.com/example/project
features:
  - title: Quick setup
    details: Start with the defaults.
    link: guide/setup.md
  - title: Flexible
    details: Customize when you need to.
---
```

Add normal Markdown below the closing delimiter. The hero title uses
`title` (or `hero.text` if no title is supplied); without either, the
usual Markdown title rules apply. Actions and cards are optional, up to
24 each. Links use the regular checked Markdown-source or output routes,
including fragments, and support HTTP(S) and mailto links. No raw
HTML, custom component, hero image, icon, or client JavaScript is
required or interpreted. The shared CSS theme can override
`--lume-home-width` and the semantic landing classes. Without
`layout: home`, pages retain the normal documentation layout.

See [real adopter checks](docs/design/ADOPTERS.md) for selected documentation from Starlight, VitePress, MkDocs and Docusaurus, and [format and authoring priorities](docs/design/COMPATIBILITY.md) for what works now, what is missing and how a separate optional editor could work. Markdown is the default; other source formats and a WordPress-style portal are not implemented.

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

Deploy the contents of `dist-docs` at your base path. For the domain root use `base: '/'`. Optional `siteUrl` is the full production URL ending at that base; it adds absolute canonical links to documents and redirect pages. It does not change local navigation or preview URLs.

### Help search engines find published docs

Set the production URL and enable a sitemap when you are ready to deploy:

```js
base: '/my-package/',
siteUrl: 'https://example.com/my-package/',
sitemap: true
```

The build writes `sitemap.xml` next to `404.html`. It contains the same
absolute URLs as the canonical links on indexable documentation pages,
not search pages, redirects, downloads, assets or old collections marked
`noindex: true`. Older versions keep their own canonical URLs and remain
readable. No last-modified dates are guessed. `sitemap` defaults to false;
if enabled, the build fails rather than emitting an empty or oversized
sitemap (50,000 URLs, 50 MiB, each URL under 2,048 characters).

Publish the file with the site at your deployment base. You can submit
its public URL to search engines yourself; Lume Docs makes no external
requests. If you control the origin's `robots.txt`, you may add a Sitemap
entry there. Lume Docs does not write that domain-wide file or promise
indexing. `noindex` and sitemap exclusion do not make content private.

Use `index.md` or `README.md` as the homepage and directory index. Other Markdown files get a directory-style URL. File names use ASCII letters, digits, underscores, hyphens and periods. Navigation is automatic, ordered by route. Relative Markdown links resolve from the source file. Use `../` to reach a parent directory within the source tree. Links above the source root fail even if a file with the same name exists at the root. Lume Docs checks heading fragments. By default, heading IDs use the sanitizer's `user-content-` prefix in generated HTML. Local raster images and PDF/text downloads are supported.

`lume-docs check` validates without writing output. The generator rejects unsafe links, symlinks and overlapping paths, and only replaces builds that it previously marked as its own. Builds are exclusive per project. If an interrupted build leaves a lock, confirm no build is running before removing `.lume-build-lock/`. If a conflicting output appears during replacement, the previous site is preserved in a recovery directory named in the error. These checks protect ordinary project changes, not a hostile process modifying files during a build. Config is trusted executable JavaScript. Raw Markdown HTML is disabled except the restricted disclosure pattern below; fenced code is text. External links are not downloaded.

## Inspect a source before migrating

```sh
npx lume-docs inspect                  # docs/ in the current project
npx lume-docs inspect website/docs     # select another relative source folder
npx lume-docs inspect docs --json      # deterministic inventory for scripts
```

This read-only report is useful before writing a Lume config. It never loads
`lume.config.mjs`, another generator's config, includes or executable source,
and never fetches a link or writes files. Select each collection separately.
It uses the same safe relative paths, supported suffixes, hidden-entry skip
and symlink refusal as the build. An unsupported filename, symlink or unreadable
source is an error; findings themselves do not set a nonzero exit status.

- **Markdown candidate:** `.md` (case-insensitive). The report flags possible
  leading YAML metadata, invalid or ignored top-level keys in that mode,
  possible directive/import markers outside code examples, and raw HTML that
  is not rendered. These are review hints, not a dialect parser.
- **Asset:** a recognized raster, PDF or text suffix. Content is not decoded.
- **Unsupported document/file:** other suffixes, including MDX, other Markdown
  suffixes, reStructuredText, AsciiDoc and notebooks. Their bodies are not parsed.
- **Unscanned Markdown:** invalid UTF-8, possible malformed/draft metadata,
  parser failure, or exceeded scan limits (2 MiB per file, 64 MiB total).
  The inventory refuses more than 20,000 nonhidden entries. Hidden and special
  entries are counted where encountered, not traversed.

File-like Markdown references are compared with files actually selected. Missing
source targets, unsafe URL forms and unsupported images are flagged. The report
provides paths and one-based source lines for findings. Code-fence bodies and
inline code are not searched. Directives/HTML hidden in other syntax, nested
metadata, generated routes, heading/anchor fidelity, site configuration,
plugins, and the meaning of a rendered page are not validated. No findings does
not mean a successful import. Use `check` after adapting files and configuring
Lume; review the actual resulting site before publishing. See the
[compatibility evidence and boundaries](docs/design/COMPATIBILITY.md).

## Import existing GitHub docs

If your Markdown files are copied unchanged from a GitHub repository, set
`githubSource` to map existing branch links to the local pages or to the exact
pinned source. Keep the original repository-relative file layout inside
`source`.

```js
githubSource: {
  repository: 'owner/project',
  commit: '0123456789012345678901234567890123456789',
  refs: ['main'],
  externalFiles: ['SECURITY.md', 'examples/demo.js']
}
```

Use the real full commit SHA. `refs` lists explicit branch or tag names to
translate. Included documents stay local; excluded files must be listed in
`externalFiles` to resolve against GitHub. An imported file may instead be
mapped to an existing local page by `localRoutes`, for example
`localRoutes: { 'CHANGELOG.md': '/changelog/' }`. This opt-in mapping
changes both relative source links and links to the matching pinned GitHub
file. List a file in either `externalFiles` or `localRoutes`, not both.
Mapped files must be omitted from the collection; their targets and any
link fragments must exist. This is useful for shared content alongside
pinned docs. A misspelled document or local heading still fails the build. Each page has a pinned source link. See the
[Lume-SSR example](examples/lume-ssr-docs/README.md) for a complete real
documentation import.

## Keep existing routes

For an existing site, choose ordered navigation sections, with each Markdown
file listed once:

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

Groups can contain pages or more groups (up to eight group levels). A page
only needs its Markdown filename when its generated route and page title are
fine. For example:

```js
navigation: [{
  title: 'Reference',
  pages: [
    { file: 'reference/index.md' },
    { title: 'Default Theme', pages: [{ file: 'reference/sidebar.md' }] }
  ]
}]
```

The current page's groups open automatically. Set `open: true` on a group to
start it open on other pages as well. Pager order follows the nested list
from top to bottom. Navigation still lists each page exactly once.

Routes and redirect targets must be local directory-style paths, and
redirects cannot overwrite pages or point to missing sections. The default
heading IDs use the sanitizer's prefix. Choose `github` only to preserve
existing heading fragments on script-free documentation pages; arbitrary
HTML and other IDs are still sanitized. If you have a custom script, keep
the default mode to avoid heading names conflicting with browser globals.

When splitting a long imported document, repeated headings may restart their
suffixes. A navigation page in `github` mode can explicitly preserve an old
public fragment with `headingOverrides: { added: 'added-8' }`. Use the ID
that would be generated for that page as the key, and the old ID as the
value. IDs in this mapping must be nonempty ASCII letters, digits, `_` or
`-`; reserved footnote IDs, missing keys and duplicate resulting IDs fail.
The heading text remains unchanged. Links use the final preserved ID. The
option does not authorize raw HTML or change the default sanitizer mode.

If you are migrating a single-page documentation site, add `legacySpa: true`
at the site level. The homepage and generated `404.html` resolve old
`#/path#heading` bookmarks and `?_r=/path` fallbacks using the actual page
routes and explicit `redirects` above. An explicit two-segment redirect such
as `/docs/old/` also handles a stale child URL like `/docs/old/removed/`.
The exact route wins if it still exists. A configured redirect fragment
wins over an incoming bookmark fragment, including on direct directory
redirects with this option enabled. Otherwise the bookmark is kept.
Unknown routes stay on the fallback page. The earlier path's query string
is not forwarded.

The option defaults to false. It does not add JavaScript to other document
pages or make a fallback a searchable or sitemap-listed document. If no
homepage exists, a small fallback homepage offers a link to `entry`; do not
also reserve `/` as a redirect. With JavaScript disabled, the original
homepage or the fallback entry link still works, but the browser cannot
resolve hash routes. For missing paths on a static host, configure its
custom `404.html` behavior to serve the file at the requested URL. The
loopback preview does this automatically for valid local requests. No
arbitrary URL targets, encoded path separators, malformed encodings or
traversal are accepted.

Native Markdown disclosures support the exact paired
`<details>` / `<summary>Plain text</summary>` block with Markdown children and
`</details>`; arbitrary HTML, attributes and nested raw disclosures are not
enabled. A terminal marked Lume.js navigation footer is omitted when the
navigation manifest supplies reading order.

See the [real Lume.js migration example](examples/lume-js-docs/README.md).
It builds all ten pinned documentation versions; it is not yet a full website replacement.

## Build multiple documentation versions

Use one collection per independent source snapshot. A build produces one
site and one set of redirects. Each collection has its own directory,
entry route, navigation and optional pinned GitHub source.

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

When no explicit navigation is supplied, each collection's Markdown routes
are relative to its entry. Use the manifest format above for existing paths.
Relative links stay in the current collection; a link starting with a
site route may point to another collection. The version chooser follows the
same source pathname in another version, or labels its introduction as the
fallback if that page does not exist. No browser JavaScript is needed.
Collection directories may not overlap; routes must stay under their own
entry. Assets are copied into each collection's own `_assets/` directory.
Set `noindex` for versions you do not want indexed by search engines.

For a site-wide page such as a release catalogue, add an ordinary collection
with `versioned: false`. It uses the same Markdown renderer and route checks,
but neither appears in the documentation version chooser nor shows the
chooser on its own pages. Ordinary collections are versioned by default.
Use `theme.links` to expose the landing page in the header.

```js
{ label: 'Site pages', source: 'content/versions', entry: '/versions/',
  versioned: false, search: false }
```

This is independent of indexing and search: the catalogue can appear in the
sitemap even though it does not represent a documentation version.

For an audited historical broken link, set an explicit
`unavailableLinks: [{ file: 'docs/README.md', href: 'missing.md' }]` in its
pinned `githubSource` collection. Lume Docs displays the link text with a
"not available in this version" note and reports the exact source commit.
The default is still to fail on broken links. Unused exceptions also fail,
so an updated source cannot silently retain stale waivers.

## Customize the site

Nothing is required. The default theme includes navigation, an outline,
previous/next links and light/dark colors. Change only what you need:

```js
theme: {
  brand: 'My library',
  logo: 'branding/logo.png',
  css: 'branding/theme.css',
  links: [{ text: 'Guide', href: '/guide/' }, { text: 'GitHub', href: 'https://github.com/owner/repo' }],
  announcement: 'Version 2 is available.',
  footer: 'Built by our team.'
}
```

Local link paths refer to existing page routes without the deployment base;
links are checked and rewritten for root or subpath hosting. Logo is an
optional raster image; visible brand text is its accessible label. All text
is escaped. Use `toc: false`, `pager: false` or `sourceLink: false` to hide
those regions. The main documentation navigation stays available.
Use `logo: false`, `links: []` or empty announcement/footer text to clear
inherited values in a collection.

Put CSS in your project (outside the generated directory). It loads after
the built-in stylesheet; file paths are checked, and each stylesheet is
copied as a content-addressed static asset. CSS is trusted site-author
code, not reader-supplied Markdown. It can affect accessibility; test
custom colors in both themes. CSS dependencies are not bundled: avoid
remote imports, or reference existing published assets using URLs relative
to the served `/_lume/` directory. For example:

```css
:root {
  --accent: #6b21a8;
  --lume-font: system-ui, sans-serif;
  --lume-content-width: 900px;
}
@media (prefers-color-scheme: dark) {
  :root { --accent: #e9a8ff; }
}
```

Public color tokens: `--bg`, `--text`, `--muted`, `--line`, `--accent`,
`--panel`. Layout tokens: `--lume-font`, `--lume-font-size`,
`--lume-site-width`, `--lume-content-width`, `--lume-sidebar-width`,
`--lume-toc-width`, `--lume-gap`. Mobile and tablet layouts adapt
automatically. More advanced CSS can style the semantic header, nav,
article, aside and footer.

For version collections, set site-wide `theme` once and add a collection's
own `theme` only for its differences. Individual values replace the site
defaults, while collection CSS layers after site CSS. Set CSS to a path
or ordered array of paths. No client JavaScript is added.

### Add an edit or feedback link to each page

Use `theme.links` for the same header links everywhere. Use `theme.pageLinks`
when a link depends on the page. For example, point edits at your docs
directory on the branch that accepts contributions and include the published
route in an issue title.

```js
// lume.config.mjs
const repo = 'https://github.com/owner/project';

export default {
  theme: {
    pageLinks({ file, route }) {
      return [
        { text: 'Edit this page', href: repo + '/edit/main/docs/' + file },
        { text: 'Report a problem', href: repo + '/issues/new?title=' + encodeURIComponent(route) }
      ];
    }
  }
};
```

The function gets a frozen object with the source-relative `file` (such as
`guide/setup.md`), final `route` (such as `/start/`, without the deployment
base), page `title` and `collection` label (`undefined` for single-source
sites). Treat the title as author-supplied text. Return an array of links
or `[]` to omit the region. For example, set `theme: { pageLinks: () => [] }`
on an archived collection to keep just its pinned source link.

Links appear in order after the article and any source link, before the
pager. Style the list with `.page-links`. As in the header, labels are
escaped, and destinations must be absolute HTTP(S) URLs without credentials
or existing page routes such as `/guide/` without a query or fragment.
Lume adds the base to local routes. It does not fetch external links.

Use only trusted config modules. The function has Node privileges. Keep it
deterministic and free of side effects. After site validation, `check` and
`build` each call it once per Markdown page (including home layouts), in
collection and reading order, awaiting each result. Watch rebuilds do the
same. An error stops the run before output replacement. The function never
runs in `inspect` or the browser. [Why this extension is small](docs/design/DECISIONS.md#0200--links-at-the-end-of-an-article).

## Status

The product documentation site is generated from [content/](content/) with its own [configuration](lume.config.mjs) and [theme](site/theme.css). Run `npm ci`, `npm run check`, `npm run build` and `npm run preview` from this checkout, or `npm run preview -- --watch` for editing. Set `LUME_DOCS_BASE=/lume-docs/` consistently when building and previewing to test a project subpath. The site opts into local body search and shows one reviewed counter example. Its source and generated output are separate from the historical migration fixtures. General plugin lifecycles, automatic browser reload and full theme replacement are not implemented. See [the research blueprint](docs/design/BLUEPRINT.md) for historical product decisions.

Lume-SSR 0.1.1 rendering modules are vendored unchanged from the unpublished packed artifact for reproducible builds; it is used only during generation. See [the decision record](docs/design/DECISIONS.md).

### Local search

Set `search: true` to add a Search link and a searchable list of page titles and section headings. For versioned collections, searches stay within the current collection. A collection can override the site setting with `search: false`. Search needs no server, extra package or network request beyond the generated static page and its small script. Readers without JavaScript can still browse every indexed link. The search page asks crawlers not to index it. Search adds no script to reading pages. It is a literal case-insensitive, normalized substring lookup (all whitespace-separated terms must match), not full-text, fuzzy or semantic search. When an exact page title or section heading matches the query, those links appear first; for API names, a final empty pair of parentheses is optional for this priority. Other matches keep their original reading order. Clear restores the complete list and its original order. A collection with over 20,000 entries or 4 MiB of generated link markup fails the build rather than silently omitting entries. Split the collection or disable search for large sites. The search output is public, just like the docs it links to. Keep private material out of public sources.

For body text, set `search: 'body'` in the site or collection configuration. This is optional: `search: true` still produces the smaller title-and-heading search, and `search: false` disables search. Body search adds prose from the already-sanitized article to the search page itself; it changes neither normal reading pages nor their scripts. It does not make any network request or need a different content security policy. It includes inline code but not fenced code, embedded demos, or image attributes. All query terms must occur in the same indexed prose block (a paragraph, list item, table row or similar), not across unrelated sections. Existing title/heading matches appear first, then matching prose destinations ordered by their shortest matching block. The result links still point to the original page or section. Clear restores original order, and the list is usable without JavaScript. The 20,000-entry and 4-MiB escaped index limits also apply to this mode. This is literal token lookup, not fuzzy, semantic or exhaustive code search; it increases the search-page transfer. See [the search adoption evidence](docs/design/ADOPTERS.md#0210--optional-prose-search).

## Source downloads and examples

Write an ordinary Markdown page for an example catalog. To let readers download
the files used by an example, list the files in your config:

```js
export default {
  downloads: ['examples/hello.py']
}
```

Then link to the file from Markdown:

```md
[Download Python example](/_downloads/examples/hello.py/source.txt)
```

The link works with or without JavaScript and saves the file as `hello.py`.
The output URL ends in `source.txt` so the server can serve the exact bytes as
plain text rather than execute the original file. Use a static host configured
to serve `.txt` as `text/plain` (preferably with `X-Content-Type-Options: nosniff`).
The local preview server already does this.

Only explicitly listed UTF-8 text files up to 2 MiB are copied. Keep them outside
the Markdown source and generated output; directories, symlinks, hidden paths
and ambiguous links are rejected. List only files you intend to make public.
The list is empty by default. Watch mode rebuilds when a listed file changes.
For versioned sites, declare downloads on the relevant collection and include
its entry route in your links (for example, `/next/_downloads/...`).

Use regular Markdown navigation and headings for your catalog. Link to a
separately hosted runnable demo if you have one. By default, Lume Docs does
not execute, embed or bundle example code. Source downloads are not self-contained runnable
packages. See [the Lume.js catalog and integrated landing recipe](examples/lume-js-docs/README.md) for a pinned real-site example.

### Optional trusted runnable examples

For a reviewed example that needs no network, storage or special browser
permissions, add a `trustedDemo` to its existing navigation page. The Markdown
page remains the host, with a description and source links you write yourself.
No Markdown setting can enable this.

```js
{
  file: 'example.md',
  route: '/examples/hello/',
  trustedDemo: {
    title: 'Counter example',
    markup: '<button id="count">0</button>',
    stylesheet: 'button { font: inherit; }',
    script: 'let n = 0; const button = document.querySelector("#count"); button.onclick = () => { button.textContent = ++n; };'
  }
}
```

All four strings are required and their combined JSON representation is limited
to 1 MiB. Supply only code that you trust enough to ship in your own site.
A sandboxed `srcdoc` iframe has an opaque origin and hashed inline script;
there is no independently served executable child file. The frame needs no
external requests. The generated policies deny resource fetches and forms;
storage and parent access are unavailable. This is **not** isolation for
hostile code: self-navigation, messages to the parent and excessive CPU use
remain possible. The markup checks catch common mistakes, not malicious HTML.
Never pass uploads, remote HTML, arbitrary snippets or unreviewed code.
This is not a bundler, and no automatic installation occurs.

The page cannot be the root route. Its restrictive policy also disallows
external media, fonts and custom runtime scripts on that page; use a normal
page when you need those. Keep the Markdown and inert downloads useful with
JavaScript off. See the [two pinned Lume.js examples](examples/lume-js-docs/README.md#optional-integrated-runnable-examples).
