# Decision history

Start with the newest decision for a feature. Earlier entries explain why it first worked the way it did; they do not describe the current version.

- [Current Lume SSR pin](#0448--align-the-vendored-renderer-with-lume-ssr-0112)
- [Optional request-time delivery](#0400-opt-in-node-request-time-delivery)
- [Lume.js for browser features](#0390--use-lumejs-for-optional-authored-ui)
- [User-facing release notes](../../content/release-notes.md)

## Decisions for 0.1.0

- Original Lume-SSR 0.1.1 pin (historical; see [current pin](#0448--align-the-vendored-renderer-with-lume-ssr-0112)): use only the unmodified renderDocument dependency closure (render.js, utils.js, async.js, registration.js), plus license from branch commit db2be5d732a924c6349e543c14c42c86828df419. The original npm tarball SHA256 is e8a6396ec9182a16ff65a89efce345292b08d294ae81093a7b19d4c71907a48b. No modifications. Once an appropriate version is on npm, replace this vendored dependency with the exact registry package. Historical registry 1.0.0 is not this API. No browser copy.
- Use the proven unified/remark/rehype pipeline from the static docs SSR recipe, with GFM and sanitized ASTs. Disable raw HTML and external images. Fail closed on broken/unsafe links. The only trusted raw HTML boundary is sanitized serialization. This is not a sandbox for config or other author code.
- Start with route-derived navigation and first H1 title, path-safe lowercase-insensitive collision checks; stage output before replacing only generator-owned directory. Index names collide rather than silently selecting one. Do not invent a feature ranking or claim compatibility with every existing site.
- Keep source and output separate. Build and check share one validation pipeline. Preview is local loopback only. No deploy automation.
- Defer search, manifest overrides, versioning, plugins, dev watcher and theme customization until real adopter use.

The initial generator uses the upstream renderDocument and escapeHtml helpers directly. The minimal closure excludes JSX, external plugin registration, streaming and optional accessibility diagnostics; the generator's own layouts use escaped template strings. The four upstream modules are byte-identical to the packed artifact, not a fork. No plugin feature is included in this release.

- Build ownership is checked again before replacement, with a per-project lock and backup recovery on conflicts. Preview checks ownership and returns a constant 404 response rather than reading an unverified error file. Finished output is readable by static hosting processes; staging remains private until complete. These are safeguards for cooperative local development, not a security boundary against adversarial filesystem races.

## 0.2.0: adopt real existing documentation

The Lume-SSR documentation uses links to the development branch alongside relative links to files outside the docs corpus. Rewriting the source Markdown would create a second version of the documentation and could alter code blocks. Instead, the optional `githubSource` configuration maps links from explicitly listed source refs to local documents, and delegates explicitly listed excluded files to immutable commit URLs. Unrecognized local destinations still fail validation. The importer copies six pinned files unchanged and records their checksums, and the generator adds a source link to each page. This is a narrow adoption feature, not a generic network fetcher, source plugin API or dependency on GitHub during generation. Omitted external files are not copied; callers verify the allowlist against their checkout. The importer verifies file existence without reading the omitted files.

We kept predictable route-sorted navigation and the existing theme rather than introducing a navigation DSL before real use. Versioned docs collections, custom themes and search remain separate milestones.

The real API reference exposed a mobile layout overflow (60 px at 320 px width), and Axe reported an unreachable horizontally scrollable code block. The theme now wraps long API names while preserving scrollable code, and generated code/table regions accept keyboard focus with a visible outline.

## 0.3.0: route-compatible Lume.js fixture

The current Lume.js site builds 403 docs in ten versions at main d03d08b.
The two adopted snapshots contain 47 manifest pages each. We prioritized
preserving exact files, existing public URL paths and heading bookmarks,
and the original grouped reading order. Explicit ordered sections and
routes let the existing manifest drive presentation without rewriting
Markdown. Native navigation disclosures keep the sidebar compact, and
only a precisely recognized terminal generated GitHub navigation footer
is omitted; the source file stays unchanged.

The opt-in heading ID compatibility mode retains sanitized heading slug
values without the prefix to preserve existing bookmarks. This is for
script-free documentation; retain the safer default when adding scripts.
Other sanitized IDs remain prefixed. The two real tutorial disclosures are
translated into a narrow semantic AST form with plain-text summary and
Markdown children; general raw HTML remains disabled.

The redirect writer accepts local routes only, rejects collisions and
unknown fragments, and uses a content-hashed CSP for the small script
that preserves incoming fragments. A meta refresh and link navigate even
when scripts are disabled. The old SPA hash/query fallback is a separate
feature not implemented here.

The original site remains the authority on all other routes. The latest
and main fixtures are built separately; combined version sources and live
examples are the next adoption gaps, not hidden behind fake links.

The real hydrateState API page exposed a 32-pixel mobile overflow from long previous/next labels; wrapping pager links prevents it without changing code-block scrolling.

## 0.4.0: combined version collections

The original site's newest stable tag per minor line and separate main
snapshot yield ten versions. One collection engine now renders every
source snapshot into a single atomic output. Source directories cannot
overlap, nested entry routes have distinct owners, and assets live under
each collection's entry. Relative Markdown links resolve within the source
version; only explicit site routes can cross version boundaries. A native
version disclosure links to the equivalent source pathname in the other
collection or explicitly labels that version's introduction when absent.
Older and unreleased pages opt out of indexing. No client code is needed.

The exact historical corpus revealed three genuinely absent
v1.0.0 getting-started links in docs/README.md. Instead of copying newer
documentation or silently producing a broken link, an exact
`unavailableLinks` exception requires pinned source provenance, preserves
the original label with a visible unavailable note, and reports the
commit. An unused exception is an error. Strict link validation and the
existing CSP-hashed legacy redirect behavior otherwise remain unchanged.

This completes the docs-route and version-selector substrate, not
homepage, live examples, split changelog, SPA fallback or search parity.

## 0.5.0: customize a working default

[Starlight](https://starlight.astro.build/guides/overriding-components/) offers
CSS/config before component overrides; [VitePress](https://vitepress.dev/guide/extending-default-theme)
offers CSS variables and slots; [Docusaurus](https://docusaurus.io/docs/swizzling)
notes that replacing internal components can require manual upgrade work.
Start with a small theme object for common branding and visibility, public
CSS tokens for visual freedom, and additive collection CSS. Do not make
maintainers fork a layout or learn a framework to change colors.

The theme is trusted author configuration, but text is still escaped,
local header links must resolve against the existing graph, and raster
logos/CSS are checked project files copied with content hashes. CSS is
not a sandbox and does not auto-import assets. Docs content remains
sanitized, no arbitrary HTML slots are introduced, and main navigation
cannot disappear accidentally. CSS layering is ordered, collection
settings replace site settings except CSS. Layout replacement and semantic
extension slots remain separate milestones requiring real users and
explicit trust/validation contracts.

## 0.6.0: local editing and compatibility

Add an explicit `preview --watch` switch rather than a second generator or
production live-reload script. It reuses the validated build and owned output
replacement; successful edits become visible after a browser refresh. Broken
edits retain the last good output. Poll source and configured theme asset
metadata serially, check each path ancestor before traversal, retry build-lock conflicts with capped backoff, and avoid repeatedly attempting a rejected source snapshot. Avoid node_modules and output scans, and require a restart
when config changes. No draft/publication workflow is implied. Keep loopback
binding, validate Host, disable preview caching, and preserve static reader
HTML. A future separate authoring portal can build from private draft worktrees.
See [COMPATIBILITY.md](COMPATIBILITY.md) for other documentation systems,
formats, capability tests, and editor roadmap.

## 0.7: authored page metadata

Real Starlight and VitePress sources use YAML title/description. Use the maintained
pinned YAML parser, not regex key extraction. Interpret only the leading block,
only when `frontmatter: true` is configured, and only plain nonempty scalar title
and description. Preserve ordinary heading-based output by default. Keep matching
H1 anchors, demote a differing body H1 rather than discard it, and keep manifest
description and escaped HTML metadata consistent. Ignore other YAML keys but
fail on explicit draft values other than false: accidental public disclosure is
worse than a helpful unsupported-format error. Reject duplicate keys, explicit
tags, anchors/aliases, non-mappings and oversized metadata rather than expanding
untrusted YAML. No custom templates, HTML, JS, route or sidebar metadata is executed.
Real-project links and unsupported structures must be accounted for by the adopter,
not silently bypassed in the core link graph.

## 0.8.0 — nested navigation

The [VitePress sidebar](https://vitepress.dev/reference/default-theme-sidebar)
and [Starlight sidebar](https://starlight.astro.build/guides/sidebar/) support
nested groups and title fallbacks. Reuse our existing pages array instead of
adding a second navigation schema. Explicit routes and labels remain valid;
omitted fields use existing route and title defaults. Group ancestors of the
current page always open; authors may opt into open-by-default groups.
Depth-first ordering keeps previous/next consistent with the sidebar.
Reject cycles, duplicates, empty groups, malformed leaves and depth beyond
eight. Native details keep navigation available without JavaScript.
The explicit list remains complete, local and validated; automatic directory
groups and external sidebar links are intentionally separate future work.

The external verifier now adds VitePress's pinned Nav and Sidebar reference
pages and follows the actual Reference / Default Theme subgroup pattern
described by the pinned Sidebar page, alongside the two Guide pages.
It is a manually adapted subset, not a lossless importer or claim of full
VitePress compatibility. Source hashes and MIT license are verified at run
time; no upstream prose is committed.

## 0.9.0: a local title and heading index

[Pagefind](https://pagefind.app/docs/) provides a chunked full-text index for large static sites, and Starlight uses it by default. [MiniSearch](https://lucaong.github.io/minisearch/) offers in-memory full-text prefix/fuzzy search and powers [VitePress local search](https://vitepress.dev/reference/default-theme-search). [Lunr](https://lunrjs.com/guides/searching.html) provides ranked term queries; [MkDocs themes](https://www.mkdocs.org/user-guide/custom-themes/) may use its default plugin and generated index. These are stronger search engines than a literal heading lookup. For the current corpus the proven need is the same title/heading lookup as the original Lume.js site, scoped by version. Use generated HTML links as the index itself: no index parser, fetching, dependency, or new runtime on ordinary reading pages. JavaScript only filters and reports matches on the dedicated search page; without it the same links remain navigable. The bounded opt-in deliberately avoids full-text search, language stemming, fuzzy ranking or global search claims. Revisit a proven indexed library when a larger corpus or body-text use case requires it.

With the pinned full Lume.js corpus (403 pages, ten collections), opt-in search produced 3,559 links. At root, the ten search pages totaled 436,632 uncompressed bytes, largest 56,824; at /lume-js/, 465,344 and 60,464 bytes. The shared filter script was 1,054 bytes. Each search page is loaded independently, not all versions at once. On this cloud Linux Node 24.24 / Chromium 158 environment with concurrent background verification, whole CLI builds took about 9.7 and 10.7 seconds; one synchronous input/filter dispatch per collection measured 0.3–3.4 and 0.4–6.4 ms respectively (not network, page load, user-perceived paint, or distribution statistics). The verifier checks every result belongs to the current manifest collection and every fragment corresponds to its generated heading, then tests matching/missing queries, Clear, focus, 320/1280 layouts, both color schemes and optional automated axe checks. Run `PLAYWRIGHT_CORE=... CHROMIUM=... AXE=... node examples/lume-js-docs/verify-search.mjs <checkout> <original site> <installed CLI>`. These are measurements of this small index, not comparative performance claims against other search engines.

## 0.10.0 — landing pages

The current real-site imports already require version entry pages. A
package homepage needs clear starting links before the reader sees all
reference material. VitePress's [home layout](https://vitepress.dev/reference/default-theme-home-page)
and Starlight's [frontmatter reference](https://starlight.astro.build/reference/frontmatter/)
use a hero and action links, and VitePress uses feature cards. Support
this small shared pattern via opt-in Markdown metadata rather than a new
route namespace or a CMS. The normal title, header, version and search
controls, and Markdown content still work. The page replaces the sidebars
and pager with an open native documentation disclosure after the content.
Structured metadata is plain text and HAST only; its destinations are
validated by the same graph as ordinary links. No separate route or
publication path, no JavaScript, no external assets or runtime package.
Limit actions/cards to 24 each and reuse the 16 KiB metadata limit.
Unsupported icons, images, VitePress components and Starlight MDX
components are not executed. Plain Markdown remains a valid landing
page. Search indexes the ordinary document title and Markdown headings,
not generated card headings.

### 0.11.0: example source downloads, not active demo hosting

VitePress provides [imported code snippets](https://vitepress.dev/guide/markdown#import-code-snippets)
and [public assets](https://vitepress.dev/guide/asset-handling); Starlight
[renders imported text with its Code component](https://starlight.astro.build/components/code/).
Docusaurus supports a [React-powered live code editor](https://docusaurus.io/docs/markdown-features/code-blocks).
Lume.js already has eleven real demo applications and a separate catalog. We
need a way to publish example source without requiring a framework or selecting
a runtime for every adopter.

Use ordinary Markdown for the catalog, regular links for separately hosted
demos, and an explicit list of public text files for source downloads. Each
file is copied byte-for-byte to a single-extension `source.txt` file inside
a directory named for its original project-relative path. Native download
links supply the basename to save. Keeping a fixed final extension also
avoids multi-extension file handler ambiguity; correctly configured static
servers must serve text as text. Never publish arbitrary runnable example HTML,
JS or CSS at active URLs or build remote embeds. This deliberately does not
provide a playground or a runnable application bundle. A future isolated
preview would need a clear author trust and origin/CSP model, actual adopter
evidence, and security tests. There is no new browser dependency, custom
Markdown syntax or third-party runtime service.

Download lookup keys and output locations cannot shadow ordinary documentation
assets. Downloads are collection-local, included in watch fingerprints and
staged with the rest of the site; the search index contains pages/headings, not
source text. Configuration is trusted author input, not an automatic file
discovery mechanism.


### 0.12.0: published URL discovery

The pinned Lume.js site already produces a sitemap: 63 URLs including all
47 stable documentation pages. The other 16 are homepage, catalog,
changelog, version and demo routes outside the versioned-docs importer.
It marks main and earlier versions noindex. VitePress also supports a
[configured sitemap hostname and deployment base](https://vitepress.dev/guide/sitemap-generation).
The [Sitemaps protocol](https://www.sitemaps.org/protocol.html) requires
absolute same-host URLs, XML escaping and bounded files; Google's
[canonical guidance](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls)
and [sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)
recommend consistent canonical URLs and sitemaps.

Keep the existing explicit production `siteUrl` contract; no host is
inferred from GitHub, preview or a package name. Opt in with the single
`sitemap: true` setting (off by default to avoid claiming pre-existing
routes). Generate one sorted XML file from the validated page graph.
Exclude assets, downloads, redirects, search, 404 and whole collections
marked noindex. Do not cross-canonicalize distinct versioned content or
invent dates. Reject path/URL ambiguity, output collisions, all-noindex
sites with sitemap enabled, and protocol size limits in both build and
check. With siteUrl, redirect canonicals point absolutely to the same
page as the local redirect, without its fragment. Without siteUrl, the
old relative canonical on redirects is retained. The sitemap is staged
and replaced alongside generated pages; preview serves XML as XML.

Do not write `robots.txt`: a project deployed at a subpath cannot define
the policy of other sites on the origin. Do not notify crawlers, add
network calls or claim that any page has been indexed. This is a static
output improvement, not a deployment feature. Search exclusion is not
privacy. Verify against the original stable 47-document URL set while
leaving the 16 unrelated routes unclaimed until the importer covers them.


### Legacy SPA compatibility (0.13.0)

The pinned [Lume.js legacy client](https://github.com/sathvikc/lume-js/blob/d03d08b05336e83635b9eafefc8f39daddde182f/site/client/legacy-links.js)
uses a hash route, a `_r` query parameter and a 404-path fallback against
46 old aliases. Directory redirects alone cannot read a browser fragment
from the server, so preserve those links with an explicit `legacySpa` switch.
The route table is embedded in the root and 404 pages from the validated
actual page and redirect graph; the same resolver handles a later hash change
on the already loaded homepage or fallback. There is no fetch, router or new runtime
dependency. A normal Markdown root remains a normal page with the extra
script only when enabled. A missing root gets a noindex entry-link fallback,
which is not included in the manifest/search/sitemap. Generated fallback
pages restrict inline scripts with an exact CSP hash. Bound the inline
script to 1 MiB and each incoming URL field to 4096 characters. Legacy path
query parameters are dropped, the alias's configured heading wins, and
only valid local path segments can select an existing destination. Do not
forward a user-provided URL or silently route to an unbuilt examples page.

The preview serves its generated custom 404 only for valid local requests
when the option is enabled, with ownership and non-symlink checks; normal
404 behavior stays unchanged. Static hosts must opt into their 404 routing.
No-JavaScript browsers follow ordinary links from fallback pages rather
than magically resolving client-only bookmarks. This is a migration tool,
not a general-purpose SPA router. The ten-version importer now enables it;
the original site's 16 remaining non-doc sitemap URLs are still separate.

### 0.13.1 — imported content and bookmarks

With frontmatter enabled, the opening and closing delimiters now accept
the same trailing spaces and tabs. Treating a padded opener as Markdown
could put a draft in the site and search results. Keep drafts outside the
source tree. The default Markdown mode does not inspect metadata.

Check local links before URL normalization. Excess parent segments used to
disappear at the origin, so a link to a repository README above the source
could silently point back to the docs README. This is a link correctness
check. The generator resolves links against the existing graph and never
opens a file on the strength of a Markdown link.

GFM footnote references and return links use literal percent escapes in
their generated IDs. Match those IDs on the same page, keep the sanitizer
prefix and encode once for the final URL. Ordinary authored heading links
still use the selected heading mode. The accessible label follows that mode.

In legacy SPA mode a fixed alias fragment now wins for direct directory
requests too. Otherwise the same bookmark could land on different sections
depending on how it reached the site. Keep the previous incoming-fragment
behavior for sites without this option. No new script or dependency is
needed on reading pages.


## 0.14.0: site-wide pages alongside versioned docs

The pinned Lume.js migration has a public version landing page that is not
another version. Adding it as an ordinary collection originally would put
a misleading eleventh entry into the chooser on every docs page and a
docs-version chooser on the catalogue itself. Instead, collections can
explicitly set `versioned: false` and retain all existing graph, route,
theme, search, source ownership and sitemap checks. Default chooser behavior
is unchanged; with fewer than two participating versions the chooser is
omitted. No additional browser script, data model for release versions,
dependency or special catalogue renderer is introduced.

The optional `import-versions.mjs` fixture reproduces the original version
table as ordinary GFM Markdown, preserving the pinned commit dates,
documentation routes and release links. It leaves the ten-version source
manifest byte-for-byte untouched. Generated catalogue provenance is
separate. This is one real non-doc route migrated, not a full-site migration:
the split changelog and 14 other sitemap routes remain outside this fixture.


## 0.15.0: shared release notes and split heading IDs

The pinned original Lume.js builder produces `/changelog/` and
`/changelog/older/` by splitting one rendered Markdown file, and all 13
references to the changelog in its versioned docs point to the shared
working-tree page. Independently rendering split Markdown resets repeated
heading suffixes, breaking bookmarks to older `Added`, `Fixed` and similar
sections. Preserve the existing heading text and allow explicit page-level
`headingOverrides` only in GitHub heading mode. Validate that every existing
heading named by the mapping is used once and that resulting IDs remain
unique; footnote IDs are reserved. This is a small migration option, not
untrusted raw HTML, a general AST callback, or a new format.

Allow `githubSource.localRoutes` to map an omitted file to an existing
validated local route instead of its pinned external URL. Do not let it
shadow copied content or an explicitly pinned external path. Resolve links
and fragments using the same site graph. Historical source bytes remain
unchanged; their only link behavior difference is explicitly matching the
original shared changelog route when this optional migration is enabled.

The combined importer adds two non-versioned, indexable Markdown pages
from the pinned working-tree changelog (including the Unreleased section),
not a moving live tag. It records source and generated hashes, a full release
index on both pages, and uses the existing renderer. No new dependency or
script is necessary; no generic release-management plugin is introduced.
The original-site build supplies independent content and navigation evidence.

## 0.16.0: real static landing and catalogue adoption

The two next missing public routes in the pinned Lume.js migration are
the homepage and example catalogue. Existing opt-in home frontmatter,
non-versioned collections, validated links, heading overrides and inert
downloads are sufficient; no renderer change or new configuration is
needed. The homepage preserves the actual pinned release's features,
sizes, source snippets and documentation actions. The catalogue retains
its eleven entries, including the original four grouped section IDs,
and makes the separation between current public live demos and pinned
source downloads explicit.

The previous 403 files, changelog, version table and redirects are not
rewritten. The optional complete reading-site fixture generates 408
pages and 52 original sitemap destinations. No new scripts or runtime
dependencies are introduced; the only active script on the root is the
already enabled legacy bookmark resolver. Do not claim runnable-demo
parity: those eleven routes and the original running home counter still
need a separate trusted execution design, along with remaining site
chrome, search and supporting assets. The generator deliberately does
not execute Markdown or turn source downloads into live HTML.

## 0.17.0: a separate trusted-source interactive proof

The eleven original live examples need more than safe Markdown rendering.
Adopt the smallest bounded proof first: two real, immutable examples
(tic-tac-toe and template-list) whose code does not require network,
storage or navigation. An explicit recipe reads exact Git objects,
bundles through the original development tool, and creates a new,
separate, noindex static directory with source and output checksums.
No generator hooks, runtime dependencies, active Markdown, or generic
code-import surface are introduced.

The only host pages are wrappers containing opaque-origin srcdoc iframes
with allow-scripts and script hashes; do not expose unsandboxed child
routes. CSP meta cannot sandbox a direct document; this matters on static
hosts with no configurable response headers. The wrappers deny resource
connections, storage access and privileged frame interactions but are not
a hostile-code execution system: self-navigation, messages and CPU
consumption remain possible. Trust is limited to the reviewed revision.
JS-off source links still work. The ordinary site's 408 pages and 52
original sitemap routes remain unchanged; the other nine examples and
full live-site adoption are explicitly unproven. The separate proof
should not be copied into the production output until route/collision,
host behavior and the remaining demo needs are deliberately addressed.

## 0.18.0: opt-in demos through the existing route graph

The two 0.17.0 proof demos do not need a new plugin system or an HTML
import surface. Attach explicit trusted executable configuration to an
ordinary navigation leaf; Markdown remains inert. The route participates
in existing link, collision, discovery and atomic staging checks. The
host uses the normal layout; a fully escaped sandboxed srcdoc holds the
reviewed example. No independently served active child file is generated.
The adapter uses the same immutable Git objects and bundle restrictions
as the separate proof and keeps native text downloads.

This is deliberately not a general secure code runner. The configuration
is already privileged executable code and only trusted demos belong here.
The policy is intentionally restrictive; it cannot guarantee no navigation,
messages or excessive CPU use from hostile code. No same-origin exception
or new required dependency was added. Keep all nine incompatible/unreviewed
examples deferred until a real adopter needs them, rather than relax this
boundary. The ordinary import remains unchanged.

### 0.18.0: adoption beyond the Lume family

The installed CLI successfully adapts selected licensed MkDocs Markdown
with explicit links and navigation, while actual Docusaurus MDX is rejected.
That is useful evidence to preserve the plain-Markdown default and treat the
next format feature as a compatibility/diagnostic problem, not as switching
on every engine. Do not rename MDX files or enable arbitrary imports just to
get a successful build. Keep the optional editor separate; the existing
loopback watcher serves real HTML and does not implement draft permissions.
The next useful design is a read-only import inventory and explicit loss
report before adding adapters or CMS-style editing. See the executable
[adopter evidence](ADOPTERS.md) and [priorities](COMPATIBILITY.md). This is a
report and verifier change, not a new release or version bump.

## 0.19.0: inspect a source before configuration

The real adopter exercise exposed missing local assets, links outside the
selected subset and unsupported MDX. Add `inspect [source] [--json]` before
any trusted-config import instead of turning `check` into a permissive build.
It shares the source inventory and safe-path rules, Markdown/GFM parsing,
restricted disclosure and frontmatter validation. Recognized formats are not
certificates of compatibility; unsupported bodies and nonlocal targets are
never opened, and potentially lost constructs are explicitly review hints.
The report does not evaluate arbitrary generator configuration or predict
route/anchor equivalence. `check` keeps its strict behavior and generated
output is unchanged. No new dependency or parser adapter.

## 0.20.0 — Links at the end of an article

A contributor needs the source filename to suggest an edit. A reader reporting
an error needs the public route. These can be different. In a two-page cookbook
built with the installed 0.19.0 CLI, `recipes/roast.md` had the route `/cook/`.
A header edit link also pointed the introduction at the roast recipe. The footer
correctly escaped an anchor as text. The built-in GitHub source link points to
an immutable commit, which we want to keep even when accepting edits elsewhere.
Editing every Markdown file or patching generated HTML would couple content to
the host and put links outside the normal theme checks.

This also matters to existing sites. The [pinned MkDocs config](https://github.com/mkdocs/mkdocs/blob/2862536793b3c67d9d83c33e0dd6d50a791928f8/mkdocs.yml#L6-L7)
uses a branch and source directory. These official APIs illustrate where the
decision belongs. This is an API review, separate from the [adopter tests](ADOPTERS.md).

| Generator | How a maintainer adds the link | Lesson for Lume Docs |
| --- | --- | --- |
| [Starlight](https://starlight.astro.build/reference/configuration/#editlink) | Set a base URL, or replace just [EditLink](https://starlight.astro.build/reference/overrides/#editlink) inside the default footer. | Keep the pager and other accessible defaults when adding one action. |
| [VitePress](https://vitepress.dev/reference/default-theme-edit-link) | Use a path pattern or a function of page data. A Vue layout can also fill [doc-footer-before](https://vitepress.dev/guide/extending-default-theme). | One function handles monorepo paths without a template language or layout dependency. |
| [Docusaurus](https://docusaurus.io/docs/api/plugins/@docusaurus/plugin-content-docs#editurlfunction) | Choose the edit target from document and version information. [Wrapping or ejecting](https://docusaurus.io/docs/swizzling) a component exposes much more of the theme. | Let old versions offer different actions. Avoid making users maintain a copied footer. |
| [MkDocs](https://www.mkdocs.org/user-guide/configuration/#edit_uri_template) | Format the input path for the repository host. [Plugins](https://www.mkdocs.org/dev-guide/plugins/) also expose separate build, template and page events. | Compute links once at a known point. A general event system would need ordering and mutation rules. |
| [Nextra](https://nextra.site/docs/docs-theme/built-ins/layout) | The docs layout uses repository settings for editing and issue feedback. | Both jobs fit an ordered list of ordinary links. |

**Decision.** Add one optional `theme.pageLinks` function to the existing
trusted config. A shared module can export it. After checking the site graph,
pass a frozen snapshot of four strings (collection can be undefined) per
Markdown page. Validate the returned links as strictly as header links before
staging. Lume owns the markup, escaping and deployment base. Nothing in
Markdown registers a function. There is no automatic repository, branch,
network request or client component. Site authors control any code they import.

Keep colors, type and widths in CSS tokens, common links in the header, and
reading order in navigation. A package with a landing page and a versioned
manual can share CSS and vary actions without replacing either layout.
A small handbook can omit the function entirely. Search continues to index
titles and headings only. If body-text searches prove necessary, test a
separate scoped index like [Starlight's Pagefind integration](https://starlight.astro.build/guides/site-search/)
against real queries and retain the static list. Consider another named region
only when two concrete layouts need it. Keep parser adapters behind the
[content checks](COMPATIBILITY.md). Do not expose raw HTML callbacks, private
renderer nodes or a mandatory frontend runtime. A future editor belongs
outside the public site.

## 0.20.1 — exact search destinations first

The existing title/heading filter was easy to use but a direct API
search sometimes listed a guide before the API reference. A frozen
36-query known-answer fixture against all ten historical Lume.js
collections found two such development cases and two further
confirmation cases. Move exact matching destination labels to the
front, leaving other matches in reading order. Empty queries restore
the original order; the no-JavaScript list is unchanged. No index changes or
new dependencies. The confirmation top-one count improved 9 to 11 of
16 positive tasks; top-five remained 12 of 16. The body-text queries
still failed. Do not represent this as full text or fuzzy search. See the
[search evidence](https://github.com/sathvikc/lume-docs/blob/89b2aaf6686bf974023d76be8dade50747b3336e/benchmark/search/README.md) in the checkout.


## 0.21.0 — optional prose lookup without a separate engine

The actual source-derived body-query gaps justified evaluating a bounded, explicit mode rather than switching the default to a general search engine. The existing ranking remains the exact-title/heading baseline. For `search: 'body'`, only already-sanitized visible prose blocks are added to existing result rows, escaped as structured data. Matching requires all whitespace-separated normalized literal terms in one block. Preserve existing results first; order new body-only results by shortest matching block, then original order. The opt-in client is separate so the existing title client and ordinary generated output remain byte-identical. Both modes use the same static links, collection boundaries and output limits. No network fetch, new dependency, WASM, hosted index or CSP relaxation. This does repeat a small amount of DOM filtering code, deliberately keeping the previously verified default asset unchanged; no independent search engine framework. Reconsider a mature optional index for larger corpora or typo/fuzzy support when measured demand and browser verification warrant it. Do not infer real user satisfaction from the known-answer benchmark.


## Self-hosted product documentation (0.21.0)

The repository's own site is now the primary documentation surface, built by
the same public CLI as consumer sites. The existing `content/` source, root
homepage, installation route and configuration route are preserved and
expanded with ordered guides, reference pages and worked examples. The site
uses the existing landing metadata, theme CSS, page links, opt-in body
search, explicit source downloads and a small reviewed counter frame. No
generator runtime changes or package version increment were needed.

The public source intentionally excludes internal design notes and benchmark
inputs. Those records remain in the repository for maintainers. The config
defaults to local root preview; an explicit `LUME_DOCS_BASE` tests project
subpaths, and an actual chosen `LUME_DOCS_SITE_URL` opts into canonical URLs
and a sitemap. No production URL, deployment or package publication is
inferred. The historical adoption and search fixtures retain their own
pinned inputs.

See the self-site regression tests and repository README for local build
and preview instructions. Browser rendering is only a verified result if
an actual browser is available; static output checks alone do not establish
visual or assistive-technology behavior.

## Documentation structure, December 24, 2026

**Decision:** Follow Lume.js at [d1cb63c7](https://github.com/sathvikc/lume-js/tree/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd): example first, concise overview, one task per guide, separate engineering evidence, one-line Markdown paragraphs and a single authoritative AGENTS.md. Move the long README contracts to focused detailed reference pages; make examples visible early in the actual self-site navigation. Pack the public Markdown and detailed reference with the unchanged generator.

**Reasoning:** A first-time maintainer needs a working install and a clear idea of the result before choosing advanced options. The old README was effectively a second manual; the self-hosted site supplies the shorter task-based guides already.

**Alternatives:** Keeping the whole manual at the entry point makes basic setup harder to find. Deleting its detailed contracts loses useful constraints and examples. Duplicating imported corpora would alter the validation evidence.

**Tradeoff:** Advanced readers follow one extra link from the concise guide. The package contains more Markdown but no additional runtime code or dependencies; the original guide routes and heading bookmarks remain. Historical sources and benchmark inputs remain unchanged. This is a documentation-only revision of 0.21.0, not a version increment or publication.


## 0.22.0: render a bounded Markdown alert dialect

- **Decision:** explicit `callouts: true` at site or collection scope, supported only for a top-level parsed blockquote whose first physical line is one of five fixed uppercase GitHub-style markers. Preserve escaped, code, inline, nested, marker-only and unknown constructs literally. The new visible label is generated text, not an authored heading or live ARIA alert. The [permitted note role](https://www.w3.org/TR/html-aria/#el-aside) avoids extra complementary landmarks.
- **Reason:** actual Coder and PowerShell documentation contains the markers. Four pinned articles pass the [before/after installed-package check](ADOPTERS.md#0220-github-style-alerts-in-two-more-real-documentation-projects), including 10 supported alerts and 2 intentionally literal list-nested markers. A dedicated opt-in stylesheet preserves the original disabled site bytes. Existing links, code, heading IDs, search and output ownership still use the ordinary validated pipeline.
- **Alternatives rejected:** globally reinterpreting blockquotes would change older documentation, and running arbitrary extension processors, MDX or includes would introduce a different trust boundary. A fixed Markdown AST transformation, followed by the same sanitizer with only the generated aside and its class allowlist added, needs no parser dependency, HTML execution, frontend framework, remote request or administrative service. CSS remains independently customizable.
- **Tradeoff:** nested alerts and other dialects are not automatically migrated, and an installed build succeeding is not proof of semantic/visual parity with an upstream site. Keep the optional editor separate, and require another pinned real corpus and explicit import-loss checks before supporting new formats.

## 0.22.0: keep non-Markdown adoption outside the generator

**Decision:** Keep Markdown/GFM as the one built-in source format. Provide a reproducible, explicitly scoped offline conversion and validation study for reStructuredText, rather than accepting `.rst` at discovery or executing a Sphinx project.

**Reason:** The [real Requests source study](ADOPTERS.md#0220-a-real-restructuredtext-migration-without-executing-sphinx) successfully maps four pages while exposing meaningful losses: external symbol inventories, badges, toctree expansion and substitutions. An actual include-dependent document is refused. Standard link, code and heading checks still work on derived Markdown.

**Alternatives:** Promoting Pandoc or a Sphinx/AsciiDoc interpreter into core would add a process/runtime dependency and invite unsafe assumptions about directives, references and includes. Renaming files or suppressing diagnostics would silently change document meaning. A mature optional parser may be considered only with a demonstrated second corpus and useful bounded contract.

**Tradeoff:** Other formats require a deliberate author conversion and review step. No generator behavior, package runtime, dependency, default output for unchanged Markdown or version increment is necessary. Maintain separate conversion evidence; the future admin/editor can use it without evaluating foreign code or publishing.

## 0.23.0: declare documentation language and direction

**Decision:** Add optional `lang` and `dir` at site and collection scope. These declare the content's language and reading direction in HTML, including LTR code blocks in explicitly RTL pages and language/direction metadata on static search results. Do not infer direction from language or change default output. Keep fixed English search and fallback shells, mark clearly English leaf labels in non-English layouts, and leave the pinned SSR implementation unchanged.

**Reason:** Real French and Arabic Markdown previously inherited `lang="en"` from the renderer, with no way to declare page direction. Browser and assistive technology language processing is an HTML-level concern ([W3C language](https://www.w3.org/International/questions/qa-html-language-declarations), [direction](https://www.w3.org/International/questions/qa-html-dir)). Locale routing, translations and full theme localization are distinct design work.

**Alternatives:** An entire translation pipeline and language registry would add configuration and UI churn before anyone has demonstrated that need. Using CSS alone cannot convey reading direction when styles are unavailable. Do not introduce dependencies or change the vendor snapshot.

**Tradeoff:** This is metadata and code-block direction, not a complete multilingual theme. English landmark labels, callout labels and search controls remain untranslated, and no browser or accessibility parity claim is made. Authors can provide separate collection labels, routes and theme links without requiring JavaScript.

## 0.23.1: isolate generated English leaf labels

**Decision:** On non-English or explicitly RTL documentation, mark the generated visible skip, search, source, browse, outline and callout labels and the English version fallback suffix `lang="en" dir="ltr"`. The version link itself retains the target collection language and direction. Apply attributes to the generated label only: neither the callout body nor author-supplied emphasis, collection name, article, navigation container or landmark gets relabeled.

**Reason and limit:** The text remains English, but should not inherit a different language or RTL direction merely because the document does. Default English output remains unchanged. This does not translate labels, establish a fully localized UI or validate how assistive technology pronounces mixed-language ARIA names and search headings.

## 0.24.0: optional local word fallback

**Decision:** A site or collection can set `search: 'body-words'` and its content language. Only when the previous body lookup finds no result, use the browser's word segmenter to retry script-containing, punctuation-free tokens. The same literal per-block matcher and ranking apply. Unsupported engines or locales use ordinary body lookup.

**Reason:** The [pinned Japanese Rust Book experiment](https://github.com/sathvikc/lume-docs/tree/evolution/lume-docs/benchmark/locale-search) showed real compound-query misses. Separately frozen confirmation improved first-five judged destinations from 3 to 10 of 10, without disturbing tested exact or negative queries.

**Alternatives:** Do not pre-tokenize the entire index, require a hosted search service, strip technical punctuation, broaden already useful matches, or default to a fuzzy/semantic engine. The small optional client is separate to preserve byte-identical previously verified output; this deliberately repeats the bounded body matcher rather than changing existing shipped scripts.

**Tradeoff:** Japanese was measured; other scripts and changing browser dictionary versions are unverified. Literal matches can still be irrelevant and word segmentation is not stemming or translation. A real browser was unavailable. Existing non-opt-in sites and static fallback keep their current behavior.

## 0.25.0: locale dictionaries, not a translation runtime

**Decision:** Add a validated plain-text `messages` dictionary at site/collection scope; expose frozen `defaultMessages` for reference. Missing keys use English and are annotated when needed. Require only literal `{title}` or `{count}` placeholders for the few variable labels. The same trusted configuration loads JSON or JS; do not fetch dictionaries, run arbitrary message templates or bundle a translation framework. Preserve the default client bytes; an opt-in search variant consumes escaped data attributes and changes only the live status assignment. Language links are existing `theme.links` with validated language/direction and destination metadata, not guessed locale routes.

**Reason:** Accessibility is an integrated requirement, not a user-selected feature. The prior branch declared page and reading-direction metadata but left generated landmark/search/empty-state/error text hardcoded English. The new text-only dictionary allows the maintainer to localize labels without replacing the generator or interface. For untranslated landmark names, use `aria-labelledby` referencing a language-marked hidden label rather than relabeling the entire navigation region. Preserve the established static no-script reading experience, native controls and focus CSS.

**Alternatives and limits:** Automatic locale detection and fallback routes, a pluralization/ICU message engine, forced frameworks, or a runtime locale fetch add complexity without an adopter request. Content/source and target labels must be supplied by the maintainer. Only explicit links are created; no page equivalence, SEO alternate links or automatic switching. Browser title text cannot carry language metadata per substring. Language-marked hidden labels are valid static markup, not proof every screen reader uses the specified pronunciation. Preview must restart after config import changes.

**Accessibility audit:** Follow [WCAG 2.2](https://www.w3.org/TR/WCAG22/) guidance for [language of page](https://www.w3.org/WAI/WCAG22/Understanding/language-of-page), [language of parts](https://www.w3.org/WAI/WCAG22/Techniques/html/H58), [bypass blocks](https://www.w3.org/WAI/WCAG22/Understanding/bypass-blocks), [focus visibility](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible), [contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum), [non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast), and [status messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages). Static tests now guard the baseline HTML controls and contrast tokens without any locale configuration. Actual layout, focus order, mobile reflow, zoom, assistive-technology behavior and custom theme/content accessibility remain test requirements, not inferred certification.

## 0.25.1: language of the search heading

An English search shell without `messages` should not relabel its author-supplied site or collection name as English/LTR. On non-English or explicitly RTL documentation, isolate the escaped name with the configured language and direction and give the query field `dir="auto"`. Keep the English shell, controls, index, assets and ordinary English output unchanged. Dictionary mode already handles the heading and input and remains unchanged. This is HTML metadata, not a claim about browser layout or screen-reader behavior.

## 0.26.0: optional directory-generated navigation groups

**Decision:** An explicit navigation group may set a source-relative `directory` instead of listing `pages`. Generate nested groups from the validated Markdown inventory and feed the resulting ordinary page/group manifest through the existing reading-order, route, collision and coverage checks. Generated order is index/README first, other direct files in filename order, then subfolders in filename order. No new route convention, content metadata dialect, browser script, dependency or plugin hook.

**Reason:** Real [Starlight sidebar configuration](https://starlight.astro.build/guides/sidebar/) combines hand-written and automatically populated groups, and [Docusaurus does similarly](https://docusaurus.io/docs/sidebar/autogenerated). The pinned Starlight reference and starter study proves that an added source page no longer requires a separate nav edit: the old explicit configuration refuses the unlisted page, while a directory group produces exactly the same output as the updated old manifest.

**Alternatives:** Defaulting everything to directory groups would alter established flat and hand-ordered sites. A broad sidebar DSL, arbitrary globbing, callbacks over untrusted content, inferred slugs, or automatic publication of hidden/draft material is unnecessary. Use the existing explicit page entry when routes, labels, demo metadata or editorial ordering differ.

**Tradeoff:** Directory layout becomes reading order for those opt-in groups; file additions are published on a subsequent build. A directory must be nonempty and cannot overlap another selected group; generated depth still respects the eight-level limit. Folder labels are simple derived text, not translated metadata. Existing explicit manifests, including Lume Docs' curated own site, remain unchanged.

## 0.27.0: source-linked code examples, not arbitrary includes

**Decision:** Configure a named allowlist of project files (and optionally a unique region) and reference an entry from an empty Markdown code fence. Read bounded public UTF-8 files outside the output and all docs source directories. Insert only literal code text into the existing Markdown AST, then use the same sanitizer. The Markdown author cannot supply a filesystem path, execute a source file, or request another collection's allowlist. Watched preview tracks the declared files.

**Reason:** [VitePress imports existing files and regions](https://vitepress.dev/guide/markdown.html#import-code-snippets); [PyMdown Snippets](https://facelessuser.github.io/pymdown-extensions/extensions/snippets/) also supports named sections, and [Docusaurus can import raw text into a code block](https://docusaurus.io/docs/markdown-features/react). A real pinned VitePress sample shows six imports from four source files. The installed experiment produces the same output as manually copying the code, and a source edit updates two rendered occurrences with no Markdown or config editing. Lume Docs itself displays the downloadable sample config from that single checked-in file.

**Alternatives:** Reuse the downloads allowlist only when the whole source should be public at its own URL; a linked region should not force a full download. Do not interpret MDX, recursively import Markdown, run a source file, fetch network content, allow arbitrary relative paths from Markdown, or introduce a plugin system to copy code.

**Tradeoff:** The generator uses its own explicit ID/fence convention rather than attempting VitePress highlight metadata or other include dialects. Regions are simple, unique nonnested marker pairs; no line-range API, dedent or language parser. GitHub's Markdown renderer does not expand the empty fence. Authors must supply public files to the trusted configuration; normal builds without it remain unchanged.

## 0.27.1: align navigation with inline direction

The version menu's physical right position placed most of a 160px dropdown outside a real RTL viewport; opening it increased document width by 110px at both 320 and 1280 CSS pixels. Replace `right: 0` with `inset-inline-end: 0` and first-level group `padding-left` with `padding-inline-start`. This is a two-property correction supported by [CSS logical properties](https://www.w3.org/TR/css-logical-1/) and [W3C RTL guidance](https://www.w3.org/International/questions/qa-html-dir.html). Preserve all HTML, client scripts and LTR layout behavior in the measured fixture. The shared stylesheet bytes necessarily change. Do not infer complete [WCAG 2.2 reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow) or assistive-technology conformance from this browser smoke.

## 0.27.2: keep mobile layout regions within the viewport

The own site's custom theme uses `align-items: start`. Combined with a stacked mobile flex layout, it lets the content take its intrinsic width; long code, tables and the embedded counter widened four pages at 320px. Bound each direct navigation, main and aside region with `min-inline-size: 0; max-inline-size: 100%` inside the existing narrow breakpoint. This keeps custom alignment and desktop layout intact without hiding content or imposing a page-wide horizontal scroller. Real Chrome checks confirm that code and tables remain locally scrollable by keyboard in both writing directions. No public API, HTML, dependency or script change. See the [WCAG reflow explanation](https://www.w3.org/WAI/WCAG22/Understanding/reflow) and adoption results.

## 0.28.0: explicit translation groups

**Decision:** A site-level optional list of equivalent generated page route groups creates reciprocal native header navigation. Each group contains unique routes and distinct normalized language tags, resolved after page discovery. Collection labels supply link text; the existing messages and language metadata paths supply accessible names and language/direction attributes.

**Reason:** Existing theme links always point to a fixed language landing page; page links require editing each translation individually. [Starlight](https://starlight.astro.build/guides/i18n/) pairs matching filenames and supplies untranslated fallback content. [Docusaurus](https://docusaurus.io/docs/i18n/tutorial) organizes locale filesystem routes and maps them in its navbar. [VitePress](https://vitepress.dev/guide/i18n) supports configurable locale paths. Lume Docs has independent collection sources and custom explicit routes; requiring correspondence avoids guessing a matching filename, version or route. The installed multilingual fixture confirms that the old version chooser mixed different languages when the source filenames matched. Only with the new translations option, filter version choices to the current normalized language, leaving existing same-file resolution and introduction fallback within that locale unchanged.

**Tradeoff:** The maintainer must list equivalent routes and update groups when routes move. No automatic translation, fallback to another topic, browser detection, fragment guessing or publication of SEO head alternates. No new client script or styling. Existing output is unchanged when the option is omitted.

## 0.29.0: collapse long language lists, not small ones

**Decision:** Keep two or three explicit language choices as direct links. Four or more use a native closed disclosure showing the localized Languages label and actual current collection. Only a site containing a large group emits the small additional CSS. Language links keep their original metadata, order and exact destinations. On affected pages the version disclosure also opens in flow, and native named disclosure grouping lets supporting browsers close one when opening the other. Both lists remain independently usable and non-overlapping without that feature.

**Reason:** [MDN's localization guide](https://developer.mozilla.org/en-US/docs/MDN/Community/Translated_content) confirms the practical need for many choices, and [its language-markup article](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/lang) shows native-language labels in a compact menu. The real eight-locale excerpt fixture grew from a 256px header for two or three choices to 302px for four and 348px for eight at 320 CSS px. A separate long-label RTL stress case reached 609px. An expandable list restores article space during normal reading.

**Tradeoff:** Opening the list takes an extra action and temporarily increases header height. Keep it in flow rather than using fragile absolute positioning, clipping, fixed height or a custom keyboard menu. Enter/Space toggle and ordinary Tab navigation work without JavaScript; Escape did not close the native disclosure in the tested browser. No new configuration, language guessing or dependence on exclusive grouping for basic layout.

## Generate API references outside the renderer

**Decision:** Use TypeDoc and its maintained Markdown plugin as an optional, explicit build-time step. The existing checked Markdown parser and directory navigation can consume this output; no generator-specific runtime or TypeScript parser belongs in Lume Docs.

**Reason:** The installed 0.29.0 package accepts the real declaration outputs of Lume SSR's six public entry points and mitt without Markdown rewriting. The static link graph, method fragments, overloads, clean source-change regeneration and search are proven by the adopter script. TypeDoc's real warnings for privately named helper types are preserved.

**Tradeoff:** Owners must regenerate the dedicated API directory after changing declarations, review the generated content and resolve unsupported Markdown or warnings in their own build. A generic Markdown recipe is preferable to embedding a second API documentation tool or permitting raw HTML anchors.

## Use generator titles for versioned API search

**Decision:** Keep the normal version collections and existing search. For new TypeDoc references, document the upstream `pageTitleTemplates: { member: "{name}" }` option rather than adding a TypeDoc-specific ranking mode or source parser.

**Reason:** The frozen actual SSR 0.3.8/0.4.0 developer-query set exposes a rank problem with kind-prefixed titles: a symbol's re-export or parameter heading can outrank the defining API page. The official [page-title template option](https://www.typedoc-plugin-markdown.org/docs/options/display#pagetitletemplates) improves first-position task results from 28/44 to 36/44 in the measured fixture and neither changes the public signatures nor mixes release search scopes. Exact declaration snapshots, version choices and checked local links already work.

**Tradeoff:** Short titles improve some lookups, not arbitrary semantic search. Generic names and mixed prose queries still miss or rank lower. Page routes and lower section headings remain, but the H1 fragment changes when its title changes; preserve existing published bookmarks instead of silently retitling historical sites. Keep this a documented optional build-tool setting, not new runtime configuration.

## 0.30.0: derive language alternates from explicit, indexable groups

**Decision:** Reuse the actual checked translation routes and normalized absolute production URLs. For each group, select only indexable members with a simple normalized language/script/region tag shape; when two or more remain, each receives the same reciprocal self-inclusive head links. Keep valid broader document language tags and all visible language navigation intact. Do not shorten codes or guess page equivalence, default locale or versions.

**Reason:** The installed prior package generates visible links and correct self-canonicals but no reciprocal head discovery metadata for equivalent translated documents. [Google Search Central localized-page guidance](https://developers.google.com/search/docs/specialty/international/localized-versions) specifies reciprocal fully qualified alternatives and describes head markup, HTTP Link headers and XML extensions as equivalent discovery methods. [Canonical guidance](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls) favors consistent same-language canonicals. The existing canonical and [sitemap protocol](https://www.sitemaps.org/protocol.html) URL list already agree, so adding duplicate alternate sitemap annotations is unnecessary.

**Tradeoff:** The author still declares the correct topic/release and actual supported language codes. The code shape check excludes extended/numeric forms that common search guidance does not support but does not maintain a search-engine registry. No `x-default`, sitemap rewrites, new configuration, indexing/ranking promise or network interaction.

## Generate static HTTP references outside Lume Docs

HTTP API documentation can be authored from the OpenAPI contract, without creating a second generator, interactive console or new source format. A maintained optional build-time renderer produces Markdown into an owned directory, after approving a bundled local input. The site generator remains responsible for links, navigation, search and safe static HTML. The [recipe and its measured limits](ADOPTERS.md#static-http-api-reference-from-openapi) establish a practical path without any new runtime dependency. Direct schema resolution, execution and remote fetching are not implicit features. Generated reference is not a replacement for contract tests or authored guidance.

## Preserve old heading fragments without replacing canonical IDs (0.31.0)

The [TypeDoc title-template adoption](ADOPTERS.md#versioned-api-references-and-symbol-lookup) showed that a useful display change can change published fragments. Route redirects are not per-fragment mappings; the existing heading override replaces a canonical ID and cannot preserve both the previous and current fragment. The measured solution is a per-source-file, per-collection old-to-current heading alias map. It works with automatic directory navigation and either heading mode. Canonical heading IDs, search and outline remain unchanged. Insert only a checked, empty static target inside the final sanitized heading/page anchor, after all existing IDs are known. No raw HTML, client resolver, inferred renames, new CSS or dependencies. See the [migration evidence](ADOPTERS.md#0310-retain-old-and-current-heading-bookmarks) and [reference](../reference/navigation.md#preserve-old-and-current-heading-fragments-together).

## Actionable link diagnostics, not another edit-link setting (0.31.1)

[Page-specific links](../reference/theme.md#add-an-edit-or-feedback-link-to-each-page) already support actual contribution URLs, collection overrides and suppression on archived versions; [pinned source links](../reference/migration.md#import-existing-github-docs) remain separate. Docusaurus, Starlight and VitePress also support edit destinations, but another wrapper would duplicate the existing contract. No inferred last-updated metadata or Git dependency. The concrete remaining maintainer problem was a failed generated heading link reported with only its file and URL; source inspection cannot validate generated fragments. Preserve existing parser usage coordinates through frontmatter offsets, report a precise failure reason, and name the generated metadata field where no Markdown position exists. Keep the first-failure check, URL policy, unavailable-link exceptions, exit behavior, output ownership and rendered bytes unchanged. See [adoption evidence](ADOPTERS.md#0311-actionable-link-diagnostics).

## Compose shared prose outside the generator

Docusaurus partial imports, VitePress Markdown includes and mdBook/Docutils inclusion solve real cross-product reuse. Lume Docs already syncs code using named snippets, but does not interpret prose includes. Native general inclusion would need source-relative URL semantics, reference and heading collision rules, recursion policy, watch dependencies and location provenance. The [reviewed composition recipe](../reference/markdown-parts.md) meets the immediate shared static Markdown use case using a data-only part list, bounded local inputs, owned staged output and a line map. It never guesses link origins or adds a template language. Preserve the existing renderer and source-position diagnostics. The [actual adopter evidence](ADOPTERS.md#compose-shared-markdown-parts) tests the recipe; no version or runtime change was necessary.


## Type the existing configuration API (0.32.0)

The installed 0.31.1 package exposed the existing identity helper and build API as untyped JavaScript. Strict TypeScript reported a missing module declaration and an implicitly-any pageLinks callback. [VitePress config IntelliSense](https://vitepress.dev/reference/site-config#config-intellisense) and [Docusaurus TypeScript support](https://docusaurus.io/docs/typescript-support) show established typed-helper and JSDoc patterns. Publish a declaration for the existing exports, including the actual site/collection option shapes, finite message keys, recursive navigation, callback context, and stable API results. Put the type condition before the unchanged JavaScript export target. A plain Config parameter checks literal keys; a generic constraint alone allows extra nested fields. Use satisfies for narrower caller inference instead of adding a complex exactness system. The init config adds only an erased JSDoc annotation, with no runtime import. The CLI still loads mjs, and runtime validation remains the authority for files, URLs, references, placeholders and relationships. No build dependency. The source-only replay checks installed packages, pinned TS 5.4.5/5.9.3 in NodeNext/Bundler, real completion probes, the dictionary key set, and byte-identical generated output for default and rich configurations. Full typed configuration is a useful new development API, hence minor 0.32.0.


## 0.32.3: missing-page recovery, without path guessing

Ordinary preview used the earlier constant error despite the generated static fallback having an entry link; only explicit legacy mode or a locale dictionary could recover. The actual installed migration fixture confirmed the dead end. Reuse the existing verified fixed-file fallback path for all valid local misses. Keep the constant for invalid methods/hosts/paths, unowned output or a missing/symlinked fallback; no request-derived file, reflection, external network or automatic route suggestion. The nonlegacy static fallback is noindex with script-free CSP and links to the configured entry, that entry's search when enabled, and the known collection entries with their escaped labels and language/direction. It is one global error document, not a host-specific locale router. [GitHub Pages custom 404](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-custom-404-page-for-your-github-pages-site), [Docusaurus localized errors](https://docusaurus.io/docs/3.9.2/i18n/tutorial) and [Starlight customization](https://starlight.astro.build/guides/customization/#custom-404-page) illustrate the host boundary. Do not change the existing opt-in legacy resolver or generated legacy fallback, and do not add a guessed canonical or new user setting. Tests of the fixed file are cooperative local safeguards, not a hostile-filesystem sandbox.


## 0.33.0: optional code-copy controls

[VitePress code rendering](https://vitepress.dev/guide/markdown), [Starlight code blocks and localization](https://starlight.astro.build/guides/i18n/) and [Docusaurus code blocks](https://docusaurus.io/docs/markdown-features/code-blocks) establish that copy controls are ordinary developer-doc UX. Actual installed baseline preserved text but had no button. Use one optional theme boolean rather than permitting arbitrary host-side script injection or introducing a renderer. Emit fixed local CSS and JavaScript only on ordinary configured pages with rendered code; no trusted-demo CSP expansion, no change to the default output or source text. Create native controls only in supported secure contexts. Direct trusted activation writes code.textContent through [Clipboard.writeText](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText), not a read, selection trick, remote call or command execution. A denied write reports failure; no permanent permission, storage or fallback. Keep labels escaped data with existing partial-message rules. The isolated browser denied the real synthetic write; controlled write-only mock tests verify exact payloads and all status paths, not a successful OS clipboard claim. Keep reading and print independent of this enhancement.

## Occasional equations remain ordinary content

Native math rendering needs a vetted TeX parser, deliberate MathML output validation and genuine accessibility evidence. Do not treat raw MathML as harmless HTML or enable a browser script/CDN by default. The installed baseline preserves a fenced TeX expression as text; the optional author-side PNG recipe for occasional formulas retains text alternatives and exact source. See the [writing guide](../../content/guide/writing.md#write-occasional-equations). Math-heavy sites should use semantic MathML-capable tools until a native integration can be demonstrated safely. No generator/dependency/version change.

## Diagrams are local assets with a linked source

Docusaurus Mermaid and Sphinx Graphviz provide specialized rendering, but the tested static docs use case does not require another parser. Use a trusted author-side PNG export, existing named snippets for the source, a nearby text explanation and a checked full-size link. Regeneration and text review belong in the author's build workflow; the generator does not infer image freshness from a code block. Real tall diagrams can split across printed pages, so offer a scoped A4-oriented custom print rule rather than changing every image's default layout. Keep the raw HTML/SVG policy and no-JavaScript reading unchanged. See the [writing guide](../../content/guide/writing.md#keep-diagrams-in-sync).

## Release notifications use the publisher's existing feed

Public GitHub release Atom feeds already carry IDs, actual update timestamps and release URLs. The real Lume.js and Vite feeds and installed collection-specific theme links establish a simpler path than a second, manually maintained release catalogue feed. The repository feed is rolling and may include prereleases or multiple packages, and docs-only edits do not create entries. The [existing link recipe](../../content/guide/versions.md#let-readers-follow-releases) gives readers a subscription destination without adding feed-fetching code to the generator or reading pages. A first-party docs-only feed is a separate use case; do not add arbitrary XML support, guess timestamps, or write post-build files that disappear on the next managed build. No generator, version or dependency change.

## Large search keeps its static fallback

Two real official Python documentation releases gave 970 reading pages, with over 5,600 links in each version's title index. The full-prose projection hits the existing 4 MiB cap; a smaller coherent guide collection fits. The actual browser compared the current client, a simple hidden-property guard, exact full-order cursor moves and a targeted title-priority move. All result/status hashes agree, but the variants fail the predeclared p95 criterion even where medians and DOM mutation counts improve dramatically. Retain the existing search and explicit cap; no runtime, dependency or version change. For a larger first-party full-text requirement, a genuinely chunked index requires its own comparison with the readable no-script fallback and exact version scope. See the [search guide](../../content/guide/search.md#which-mode-should-i-use).

## Separate chunked search remains an experiment

The same 970-page Python projection produced real per-version Pagefind indexes in a disposable static stage. The local browser prototype discovers 10/10 intended pages versus native title search's 4/10 and improves first-visible timing, but first-query response bytes grow 2.55–2.83× and a zero-result native query becomes 35/34 Pagefind matches. Different ranking and tokenization are not a faithful native optimization. Keep native title navigation, the explicit cap and simple defaults; do not add Pagefind, change CSP or write extra files into the managed output. The [chunked search experiment](https://github.com/sathvikc/lume-docs/tree/evolution/lume-docs/benchmark/search-partition) records the source-separated prototype and measurements. No runtime, version or dependency change.

## Release promotion is an explicit compatibility decision

[Docusaurus versioning](https://docusaurus.io/docs/versioning) provides a
built-in snapshot command, versioned sidebars, and configurable latest/next
paths. [Starlight Versions](https://starlight-versions.vercel.app/getting-started/)
archives content through its Astro plugin and version collection. Both
address real versioning needs; neither comparison is a speed or coverage
benchmark. Lume Docs already supports independent pinned Markdown sources
and verified route/heading mappings. Avoid another release format,
automatic source copying, a second configuration entry point, or guessed
topic equivalence.

The actual Lume.js release from historical main d03d08b and stable 7c25ae3
(v2.7.0) to d1cb63c (v2.8.0) removes all 47 `/docs/next/` routes when there is
no further unreleased version. A successful ordinary check/build cannot
detect that loss. The example opts into 47 reviewed redirects by exact
source filename; the current stable 2.7 sources remain byte-identical in
their versioned archive. Reject missing or ambiguous file matches and
existing source-route collisions instead of guessing destinations.
The existing manifest omits title anchors and alias IDs, so verify actual
article IDs from generated HTML. For this promotion there were no missing
IDs on the chosen destinations. This proves bookmark address compatibility,
not equivalence of changed language or API behavior.

The existing generator is sufficient: no new API, runtime, dependency,
config schema, package-version or default-output change. Document the
[release workflow](../../content/guide/versions.md#promote-a-release-without-losing-bookmarks)
and reproduce the concrete case with
[verify-promotion.mjs](../../examples/lume-js-docs/verify-promotion.mjs).
The workflow checks old/new documents and source hashes without editing
either original repository. The selected preview route is deliberately
retired, not silently reassigned to the next future development version.
The default version picker remains exact-source-file matching with clearly
labeled introduction fallback; it does not infer renamed files. Existing
directory redirects preserve dynamic incoming fragments only with JS;
no-JS readers reach the new page, but not necessarily the original section.

## 0.34.0: automatic watched-preview refresh, without deployment changes

[Starlight](https://starlight.astro.build/getting-started/),
[VitePress](https://vitepress.dev/guide/getting-started) and
[MkDocs](https://www.mkdocs.org/getting-started/) all establish automatic
local preview updating as a normal docs-author workflow. The installed
0.33.1 SSR fixture proves a successful watch build previously required
the author's manual reload. Keep the existing watched build, lock,
validation and replacement logic; the local server advertises an opaque
revision for the current committed, owned output. An ordinary reading page
served in explicit watch mode gets fixed, transient reload code. It
serially polls an ordinary HEAD of its own same-origin URL every 500 ms
(with a 5-second request timeout) and performs a natural full page reload
when a new revision is observed. No new endpoint, long-lived connection,
source read, third-party dependency or generated artifact is needed.
Independent review found a real race: a successful HEAD could be delayed
into the next build's two-rename directory gap, so its reload mistakenly
landed on a strict 404 and stayed there. Use the owned directory and its
unchanged ownership marker identity before and after each watched read.
A stable read can serve last-good bytes while a build prepares; a missing
file or changed generation is retried across the existing build lock, up
to five seconds. Salt and hash the directory/marker identity per server
session; never label an older read with a newer generation. This also
covers a separately invoked build, while rollback to the original folder
and marker keeps the previous revision. Never read staging or backups.
A prolonged outage returns a strict, script-free 503 with manual recovery,
not a false 404. Existing method, loopback, host, path and ownership
checks still apply.

Preserve the generated strict content security policies verbatim: search,
trusted demos, redirects and all errors are not decorated. They and
JS-disabled browsers use manual refresh. A valid deletion can automatically
land an already open ordinary page on the generated 404, but the strict
404 does not poll; manually reload it after restoring the file. This is
development-only full-page reloading, not a promise of component state
retention, instantaneous HMR or cross-machine access. Generated files and
ordinary preview output remain unchanged for equivalent sources/config.
See the [watch experiment](../../benchmark/watch-refresh/README.md) for
the pinned installed-browser proof.

## 0.35.0: optional static code tokens

[Starlight](https://starlight.astro.build/guides/authoring-content/) and
[VitePress](https://vitepress.dev/guide/markdown) make syntax colors familiar
to technical writers; the latter uses [Shiki](https://shiki.style/guide/install).
Keep the plain default. A trusted theme callback can return nonempty,
exactly reconstructing text tokens or undefined for a language block.
Only a fixed prefix class and inert text/span nodes cross into the rendered
tree, after search preparation. Reject malformed tokens before replacing
output. No raw HTML, inline style, additional runtime script, parser,
mandatory dependency, or change to unconfigured output. Explicit false
disables an inherited collection callback. The optional author-owned Shiki
4.8.2 recipe uses a fixed high-contrast code panel with safe fallback for
unknown colors/languages, large blocks and text normalization; it is not
a native engine, grammar support guarantee or line-number widget.

### Unicode token boundaries (0.35.0 correction)

Independent review identified a valid-looking UTF-16 slice that split a
supplementary scalar into two independently serialized spans. Reject
boundaries between a high and low surrogate before producing any span,
regardless of style. This is a narrow rendered-text invariant, not a
change to Markdown source-byte decoding or a claim about grapheme-level
styling. The installed browser regression proves exact mixed Unicode
text/copy, rejected split, last-good watched output and correction.

### 0.35.0 — optional host HTTP redirect export

**Decision:** Keep the generated HTML fallbacks and ordinary configuration unchanged. Package a small read-only post-build example that exports the existing `redirects.json` into exact Cloudflare Pages or forced Netlify rules. Source routes acquire the configured base once; destination routes already include it. Verify targets against the generated manifest and each source against its generated redirect fallback. The maintainer chooses a supported HTTP host and stages its rules separately; no automatic host config, new generator option or runtime dependency.

**Reason:** The earlier real release-promotion proof kept old routes and IDs but a script-disabled browser lost the incoming fragment through HTML meta refresh. RFC 9110 specifies inheritance of the incoming fragment for a 3xx Location with no fragment; a fixed fragment in Location takes precedence. Actual local Chromium confirms this for the pinned 47 retired preview routes, 46 legacy routes and three extra heading-alias/Unicode controls at both bases.

**Alternatives and tradeoff:** Retaining the old page works for file-only hosts but may duplicate content or tie new releases to old paths; a JavaScript redirect does not satisfy no-JavaScript reading. A new generator adapter or automatic provider setting is unnecessary because the checked route map already exists. The recipe preserves default artifacts, but requires a separate publication step and actual host verification. CDN matching, normalization, destination-fragment interpretation and query handling are not inferred from the local server. Version remains 0.35.0. See the [user recipe](../reference/http-redirects.md) and [proof](../../benchmark/http-redirects/README.md).

## 0.35.1 — keep the version picker in flow

A real ten-version Lume.js site showed the open, absolutely positioned version list covering the center of keyboard-focused navigation summaries at a 320 CSS pixel viewport. The bounds and hit testing reproduced the overlap with and without JavaScript. See [WCAG 2.2 focus not obscured](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum) and [enhanced focus visibility](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-enhanced).

Keep native details and summary markup, but open the list in normal layout flow. The extra vertical space is intentional: it trades a temporary layout expansion for visible focus and no menu script, artificial ARIA role, focus trap or Escape handler. Native Enter/Space closes the disclosure after returning focus to its summary. Preserve all routes, labels and theme tokens. Theme CSS is still author-controlled; this is a default correction, not a guarantee for arbitrary themes.

## 0.35.2 — bounded Markdown reuse during watched preview

The actual 403-page, ten-version Lume.js author's workflow repeatedly parsed identical pages despite edits confined to one document. Keep the full validation and staging transaction instead of introducing partial site writes or a persistent dependency graph. In an explicit watch session, reuse sanitized Markdown trees keyed by exact body and terminal navigation-footer mode, serialize before downstream mutation, and deserialize a fresh tree for each hit. Frontmatter, routes, IDs, aliases, translations, links, search, theme callbacks, asset preparation and file reads still run each build. Collections using snippets or callouts bypass reuse because those transforms have additional inputs.

Bound retained encoded key/tree payload to 24 MiB and 512 entries per session (not a process memory bound). Stop admitting when full, rather than evicting an entire hot set on a repeated large sequential scan. After a successful build discard entries not seen; a failed partial scan does not discard the previous hot set. No setting, disk cache, dependency, public API or deployment artifact is introduced. First-load memory and latency may increase, and larger or snippet-heavy projects can see less benefit. Cold standalone builds and checks remain uncached. See [the paired study](../../benchmark/watch-scale/README.md).

## 0.36.0 — retain narrow inline semantics without raw HTML

GitHub Docs [style guidance](https://docs.github.com/en/contributing/style-guide-and-content-model/style-guide) prescribes native keyboard tags, and actual Markdown from GitHub Docs, VSCode Markdown, primecount and Thermopack uses bare keyboard, superscript and subscript pairs in prose, tables, links and disclosures. The existing raw HTML pipeline dropped all three tags; in primecount, the maximum 10 to the power of 31 became the adjacent digits 1031. Unicode substitutions or backticks do not cover arbitrary subscript/superscript characters or keyboard semantics.

Add only `inlineSemantics: true` (site default false, explicit collection false can override). Convert exact matched attribute-free pairs from inline Markdown AST nodes to fixed named semantic nodes; preserve ordinary parsed children and source diagnostics, bound nesting, then use the same sanitizer, links, heading and search passes. Do not enable raw HTML, arbitrary attributes, whole HTML blocks, custom directives, or other tags. The default is deliberately unchanged for existing sites. The private watch cache distinguishes this rendering choice even when collections share identical source text. No additional dependency, stylesheet or client script. See [native browser and real-source evidence](../../benchmark/inline-semantics/README.md).

## 0.37.0 — explicitly connect renamed version topics

Lume.js v2.2.1 (7bca6df078e5ee9c5aa72adf80ca2b9432dc4efa) to v2.3.1 (08d48288c76d80542be4195983814bf21cc4a5c7) moved the isReactive and withPlugins documentation from core paths to addons paths, preserving the topics. Both directions of the existing source-filename picker therefore linked to introductions despite real matching pages. Redirects preserve old addresses, not topic equivalence; title-based guessing would be ambiguous and might cross languages.

Add an optional site-level list of exact generated routes, following the translation group's familiar shape but enforcing one member per versioned collection, same normalized language, disjoint routes and actual page existence. A group is authoritative for its members, including missing-version introduction fallback; also prevent unmapped source-filename matches from silently claiming an explicitly mapped topic. This requires listing all relevant versions for a renamed topic, but avoids an ambiguous partial mapping. Default filename matching, existing visibility rules, translation groups, redirects, search, content and styles remain unchanged; no browser JS or new dependency. See [actual pinned corpus evidence](../../benchmark/version-topics/README.md).

## 0.38.0 — collect independent link diagnostics when explicitly requested

The actual 403-page versioned Lume.js migration fixture demonstrated the cost of sequential repair: eight controlled independent URL failures needed eight failed ordinary checks and a final successful check. Keep the existing source graph, sanitizer, link resolver and exact diagnostic redaction. An explicit `check --all-links` (API invocation option `allLinks: true`) records only known per-node link/image errors and retains the ordinary traversal order. Limit the list to 100; only claim additional errors when another was encountered.

Do not catch arbitrary exceptions or attempt partial source parsing, unsafe filesystem traversal, or output generation with failed links. Before the link-only pass, finish graph prerequisites; after collected errors, stop remaining validation (including deferred unused declared exceptions). With no URL errors, continue the normal full check. Default check/build/watch and success result are unchanged. A private marker identifies exact link diagnostic errors without changing their ordinary Error shape. No generator config option, persistent cache, dependency or client asset. See [controlled real-corpus proof](../../benchmark/all-links/README.md).

## 0.38.0 — retain raster-only image delivery

Five pinned Rust Book and Rust compiler guide references establish a real SVG migration need. Use the existing author-side PNG workflow with a maintained static renderer rather than expose SVG or add a homegrown security sanitizer. Image embedding does not prevent direct navigation to a published SVG; a trusted exporter is not an untrusted-input boundary. This preserves the current publication and raw HTML policies.

The tested standalone exporter needs the right fonts: default conversion succeeded while erasing labels, and one font substitution overlapped borders. Reviewed explicit font choices restored the selected diagrams; their 1600px PNGs occupy 8.3 times the original source bytes. This is suitable for ordinary static documentation but not a replacement for interactive or scalable vector content. See the [migration study](../../benchmark/svg-migration/README.md). No dependency, API or version change.

## 0.38.1 — preserve a used search when returning from its result

The installed ten-version Lume.js corpus and pinned Japanese/Arabic chapters lost their query and filtering on browser Back, even when delivered from a cacheable static server in the tested browser. Use an existing entry's bounded browser history state only when the reader activates an ordinary same-tab result. Restore the filter from that entry and resume keyboard result focus when appropriate; Clear or editing removes the stored query. Do not enable autocomplete for all typed queries, push history entries, add a shareable query URL, use global storage or intercept links.

Embed one shared helper in the existing selected search script. The filter, static fallback, scoped index, locale labels and ordinary reading pages do not change. Browser history can persist locally and may be restricted; no privacy beyond avoiding generated query URLs/requests or restoration guarantee in such environments. No added dependency or settings. See [browser proof and limits](../../benchmark/search-history/README.md).

## 0.38.1 — reviewed AsciiDoc preconversion, not a new native format

Three pinned Apache Camel pages establish a useful real AsciiDoc adoption path alongside the earlier RST evidence. The current standalone Asciidoctor.js SECURE renderer and sandboxed Pandoc HTML-to-GFM conversion need explicit cross-reference, code-language, note, tab and heading-ID adaptations. The direct conversion fails 40 URL checks; unreviewed generated includes and another Antora tabs page are refused. Secure mode leaves include references and passthrough markup, so its output must not be published as safe HTML.

Keep this recipe source-specific and author-time only. Preserve ordinary Markdown, checked links, native bookmark aliases, licensed raster assets and clear text alternatives. Replace one known interactive tab block with three labeled code examples rather than run Antora. Source-specific adaptation and review are unavoidable; no generic format parsing, new dependencies, security sanitizer or version change. See [the bounded migration proof](../../benchmark/asciidoc-migration/README.md).

## Keep Unicode content separate from source-path migration

Unicode titles, text and heading IDs are already supported. A real repository with many Unicode filenames still needs an explicit, unique ASCII copy map and link rewrite. Do not add native Unicode routes or silently transliterate merely to import a corpus: normalization, case collisions, percent-encoding and host behavior require an explicit contract. Preserve bookmarks through verified same-origin host rules where available, not a guessed cross-origin redirect. [Measured migration](../../benchmark/unicode-path-migration/README.md) uses a narrow pinned author-side fixture; it does not change the runtime or provider exporter.


## 0.38.2 — use current Lume SSR to render the static shell

Keep SSR a build-time dependency, not a browser runtime. The approved 0.7.2 source at [22de1ab](https://github.com/sathvikc/lume-ssr/tree/22de1abe3a34cd544fa9e8238c6bc9c2bb13d72c) provides `renderDocument` via its public render subpath and `escapeHtml` via its public utils subpath. The same four-file import closure and MIT license are copied byte-for-byte from the locally packed approval commit. See `vendor/ssr/provenance.json` for source, package and file hashes. The correct upstream release is unpublished; the historical registry 1.0.0 does not provide this API.

Use the new `htmlAttrs` option to serialize the validated document direction instead of postprocessing the opening tag. Head, body and scripts remain trusted serialized HTML slots: Markdown must still be sanitized, local links checked, and authored values escaped before passing them. This is not a sanitizer or a change to static defaults. No new package dependency, renderer fork, client hydration or rendering mode.


## 0.39.0 — use Lume.js for optional authored UI

Use the exact official Lume.js 2.8.0 global distribution and MIT license (npm release gitHead d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd, see `vendor/lume-js/provenance.json`). Emit the shared script only if search or code copy actually needs it; no new npm dependency and no mandatory JavaScript for reading. The own counter embeds the same exact upstream script in its existing CSP-hashed isolated frame.

Search keeps the static link list and pure ranking algorithm, while Lume state, bindings, effect and repeat adopt and update the same keyed nodes. Copy uses an inert template for mounting controls, Lume state and handlers for interaction, and the native Clipboard API. URL/History, focus, visibility and local preview HTTP polling remain small native platform adapters, not separate UI engines. Author-supplied trustedDemo code remains explicit trusted configuration. No change to the core static rendering architecture. No modifications to the vendored library.


## 0.39.1 — watch the query explicitly

The first Lume.js search migration used an auto-tracked effect that wrote a new result array inside a synchronous batch. The repeat subscriber reads the written array during that same tracking scope, causing 100 re-runs before the loop guard. The final ordered list was correct, but Chrome logged an error on each query and frame latency regressed. A minimal reproduction against the exact upstream bundle and real-page console/timing observations are recorded in [the migration evidence](../../benchmark/lume-js-dogfood/README.md).

Use the documented explicit `watch(store, 'query', ...)` primitive for the single known input. The list is still rendered by Lume repeat, and input, status and events use Lume bindings. No custom reactive engine, no vendor edit, no change to search ranking or history. This addresses an application-level dependency-tracking mistake; the upstream reproduction is evidence, not a claim that all nested tracking is a library defect.

### 0.39.2: ship only the Lume.js exports used by the site

The full browser distribution includes addons and handlers the documentation site never calls. Keep using Lume.js itself, but bundle the seven used exports from the exact verified 2.8.0 registry source using a pinned maintainer-only esbuild recipe. Retain the MIT license, original release identity and output hash. No bundler, network access or additional dependency is required to install Lume Docs or build a site. Retain the shared asset URL, existing CSP, cache reuse and static fallback. The source is not patched or forked.

The attempted search guard reduced DOM attribute mutations, but its end-to-end frame and script timing were not consistently better. It also enlarged the app script, so it is not shipped. The application remains byte-identical to 0.39.1; Lume.js still owns the keyed list, ranking and history are unchanged. See [the measured optimization](../../benchmark/lume-js-optimization/README.md) for the retained negative measurements and isolated bundle-only diagnostic.

### Rendering modes: first prove one delivery model

Keep SSG as the product default. Request-time SSR is a delivery choice, not a new documentation language or automatic freshness feature. Research the same validated graph, Lume SSR reading renderer and optional Lume.js interaction under both delivery paths; separate per-route prerender policy, client behavior, cache and deployment. The [architecture proposal](RENDERING-MODES.md) defines the distinctions, optional future author interface and acceptance gates. The [research-only feasibility proof](../../benchmark/rendering-modes/README.md) exposes private generator functions in a disposable installed package; no production API, server or version change follows from this decision yet.


### 0.40.0: opt-in Node request-time delivery

Keep `build` and `preview` unchanged. The optional `serve` command and typed API validate one public source generation before listening on loopback. Extract the existing non-reading emission into one internal function used by both delivery paths; only known reading routes retain a layout closure instead of written HTML. Shared assets, search, redirects and error page are materialized at startup. No per-request source IO, author callbacks, new browser runtime, network source loader or cache. Explicit port choice, GET/HEAD, fixed errors and private/no-store are the small local contract. Do not advertise a public production host or a speed gain. See [server reference](../reference/serve.md) and [measured adoption](../../benchmark/node-serve/README.md).


## 0.41.1 — keep the default viewport with Lume SSR 0.8.0

The [approved renderer](https://github.com/sathvikc/lume-ssr/tree/b94009949937201f5140b0eb110042f7ffd2b7d1) adds an optional viewport string or omission for standalone applications. Docs uses its existing responsive width=device-width and initial scale defaults on reading pages, search, redirects and errors. A separate sandboxed demo retains its own fixed viewport. There is no demonstrated Docs safe-area or full-screen PWA adopter requiring an arbitrary override, and disabling zoom would undermine readability. Keep the existing default, no new Docs setting. The four-module closure and license are copied from the exact locally packed upstream version; only render.js changes. See [pin](../../vendor/ssr/provenance.json).

## 0.44.0 — opt-in tab icons for reading pages

[Starlight](https://starlight.astro.build/reference/configuration/#favicon) takes a favicon path in its public directory. [VitePress](https://vitepress.dev/reference/site-config#head) uses an explicit icon link in its head configuration. The [HTML Standard](https://html.spec.whatwg.org/multipage/links.html#rel-icon) allows browsers to fall back to the origin-root `/favicon.ico` when no link is declared. Lume Docs can already emit that file for a single source mounted at the origin root. A project base or collection changes the published image path, and a logo in the page body cannot declare a tab icon. Host rules or output postprocessing require extra deployment steps and a shared origin-root icon cannot distinguish collections.

Use a project-relative PNG or ICO through the existing theme asset pipeline. Both suffixes are already served as images, and PNG and ICO cover common tab-icon workflows. The shared content-addressed route deduplicates identical theme files, including an icon reused as a logo, and changes when watched preview picks up an edit. The collection selects the asset and the base prefixes the shared URL. The reading shell declares the icon in HTML. Trusted demo parents already allow same-origin images. Search keeps its image-blocking policy, and redirect and error pages keep their fixed shells. See the [favicon probe](../../benchmark/theme-favicon/README.md) for the browser and package checks.

## 0.44.4 — reuse emitted heading fragments in Markdown

The [Japanese Rust Book probe](../../benchmark/copied-heading-links/README.md) verifies that ordinary Unicode source slugs already work. It also verifies that 0.44.3 rejects an authored copy of the exact fragment from the generated outline, even though Chromium follows that permalink directly. Support this copy workflow through the existing local destination graph. In safe mode, after ordinary lookup misses, compare the decoded fragment with exact emitted IDs collected for Markdown headings and configured heading aliases. Include the page anchor made from the first H1 and exclude generated footnote IDs and surrounding layout IDs from the fallback.

Putting copied IDs ahead of source slugs could move an existing link when a heading itself starts with `user-content-`. Stripping prefixes or normalizing Unicode would admit spellings that differ from the actual ID. Exact fallback preserves source precedence, uses the existing single decode and encode steps, and adds a lookup set per safe page. The original reading URLs still work as native fragments.

## 0.44.8 — align the vendored renderer with Lume SSR 0.11.2

The approved standalone renderer has changed since the 0.8.0 pin. Copy the same four-module closure and license from the exact 0.11.2 local artifact, not the unrelated registry release or a hand patch. Only render.js and async.js change; Docs supplies synchronous serialized document slots, so the upstream asynchronous array failure fixes are not a demonstrated Docs bug fix. Keep the default viewport and existing public rendering modes. The [pin](../../vendor/ssr/provenance.json) records the exact source and archive.
