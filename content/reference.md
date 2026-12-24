# Configuration

## Paths

Choose a source directory and output directory in `lume.config.mjs`. For a project hosted under a subpath, set `base` to a path such as `/my-project/`.

## Search discovery

For a public site, set `siteUrl` to the full production URL including
`base` (for example `https://example.com/my-project/`). All document and
redirect canonical links then use that production URL. Add `sitemap: true`
to produce `sitemap.xml` at the deployment base. It lists only indexable
Markdown pages; search, redirects, assets and `noindex` collections are
excluded. A sitemap is a discovery hint, not an indexing guarantee or
an access control. Submit its public URL after deployment if you wish.

## Links

Use relative Markdown links. Missing pages and headings fail the build. Arbitrary raw HTML is not rendered. Plain-text Markdown disclosures are supported.

## Existing GitHub documentation

Keep the repository-relative Markdown paths in the source directory. Set
`githubSource.repository` to `owner/repo` and `githubSource.commit` to the full
commit SHA. List branch names to translate in `githubSource.refs`. Links to
included pages stay local, and each page links to its original source.
List intentionally omitted files in `githubSource.externalFiles` to link
them at that exact commit. Missing links still fail the build.

## Existing routes

Set `entry` to the starting route (default `/`). An explicit
`navigation` array of sections can specify each source file, route and
navigation title. Use `headingIds: 'github'` only when preserving old
heading bookmarks on pages without client scripts. The default prefixed
IDs are safer for pages with custom scripts. Local `redirects` map old
directory-style paths to existing routes or headings, with a script-free
fallback.

Enable `legacySpa: true` only when migrating old client-side routes such
as `#/docs/old#heading` or `?_r=/docs/old`. The root and custom 404 page
use the built routes and redirects to resolve them. An unrecognized URL
stays on the fallback page, and ordinary documents are unchanged except
for a possible root-page script. Without JavaScript, readers can follow
the fallback links to the documentation entry. On a static host, serve
the generated `404.html` at missing paths to support old deep links.

## Documentation versions

Use `collections` to build separate pinned source snapshots into one
site. Each collection needs a distinct label, source directory and entry
route. Each can set its own navigation and GitHub source, and can opt out of
search engine indexing with `noindex`. The version picker links to the
equivalent source file in another version; if absent it opens that
version's introduction. Relative links remain within the current version.

## Theme

The default theme needs no configuration. Add a `theme` object for brand
text, logo, header links, announcement and footer; use a project CSS file to
change colors or layout tokens. Site theme settings apply to each collection
unless overridden; collection CSS layers after shared CSS. See the
[project README](https://github.com/sathvikc/lume-docs/tree/evolution/lume-docs#customize-the-site)
for examples and the full token list.

[Back to overview](index.md)
