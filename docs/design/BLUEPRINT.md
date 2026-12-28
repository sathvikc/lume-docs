# Lume Docs — implementation blueprint

**Status:** The original proposal, written December 23, 2026. It includes ideas we did not build. See the [current user guides](../../content/reference.md) for what works today and the [decision history](DECISIONS.md) for what changed.

## 1. Mission and positioning

Generate excellent technical documentation from ordinary Markdown with the least possible project setup. Produce portable static HTML, CSS and assets that work on any static host. Give maintainers a polished, accessible default theme; make customization deliberate, documented and reversible.

First prove the product on its own documentation, then Lume-SSR, then Lume.js. After those real users, make the workflow reusable for any package, even one that has nothing to do with Lume.

**Product bet:** a documentation-specific build tool with standards-first output, no mandatory frontend framework, no mandatory browser hydration, no hosted service/account, and no proprietary content format. Compete on the complete author-to-published-docs workflow, not the number of plugins or the claim that a tiny library alone builds better sites.

The existing [Lume ecosystem vision](https://github.com/sathvikc/lume-ssr/blob/ada362bd1fa54a833d03319b54811627f8b2d1e7/docs/design/VISION.md) explicitly names Lume Docs as a planned library. Use Lume-SSR where appropriate for build-time HTML and Lume.js where appropriate for small independent browser interactions. Consumers should not have to learn or install either separately just to publish Markdown. Do not make Lume Docs dependent on a future Lume.js v3 release or new SSR feature.

### Users and jobs

- Package maintainer: install a generator, point it at existing Markdown, write a few metadata fields, build and deploy without learning a frontend framework.
- Documentation writer: ordinary source files read well on GitHub; navigation and internal links keep working as docs grow.
- Theme/plugin developer: use predictable public extension APIs and CSS tokens, not copy a framework's private internals.
- Reader: readable documentation with keyboard/mobile navigation, section links, code examples and fast local search. Core reading and navigation must work with JavaScript disabled.

### Non-goals

Not a WordPress clone, CMS, database-backed editor, accounts/permissions service, hosted documentation marketplace, general web framework, client router, hydration engine, proprietary Markdown dialect, custom Markdown parser, universal build system or AI chatbot. Do not reinvent parsers, highlighters, search engines or OpenAPI/TypeScript documentation generators. Integrate proven tools when the benefit is real.

## 2. Competitive lessons

These are documented features and tradeoffs, not a market-share ranking or measured benchmarks.

| Product | What to learn from it | Tradeoff / opportunity for Lume Docs |
|---|---|---|
| [Astro Starlight](https://starlight.astro.build/) | Excellent docs-specific defaults, accessibility, Markdown/MDX/Markdoc, local Pagefind search, Expressive Code and extension points ([plugins](https://starlight.astro.build/resources/plugins/)) | Strongest direct design reference. Match the author/reader basics while avoiding requiring Astro and a framework component toolchain. Don't assume users will switch without proof. |
| [Docusaurus](https://docusaurus.io/docs) | Versioned docs, sidebars, translation and mature docs workflows | Its versioning snapshots content and theme swizzling requires care during upgrades ([versioning](https://docusaurus.io/docs/versioning), [swizzling](https://docusaurus.io/docs/swizzling)). Keep immutable source refs and documented slots rather than defaulting to copied folders/private component overrides. Hosted search can be optional ([search](https://docusaurus.io/docs/search)). |
| [VitePress](https://vitepress.dev/guide/what-is-vitepress) | Clean setup, Markdown-first workflow, strong developer documentation and local search | Markdown compiles to Vue components through Vite. Use static HTML and optional browser modules for the baseline; no mandatory Vue dependency. |
| [Material for MkDocs](https://squidfunk.github.io/mkdocs-material/getting-started/) / [Zensical](https://zensical.org/docs/compatibility/mkdocs/migration/) | Cohesive navigation, extensions, presentation, configuration, migration-friendly architecture | Material announced EOL May 5, 2027; successor migration docs illustrate why portable source content and upgrade contracts matter. Do not treat this as a claim that either is inferior. |
| [Fumadocs](https://www.fumadocs.dev/docs) / [Fumapress v2](https://press.fumadocs.dev/blog/fumapress-v2) | Separation of content/core/UI, source adapters, extension ecosystem, API documentation | React/Vite-based approach solves sophisticated sites; learn from modularity while protecting ordinary Markdown, static output and independent browser behavior. Configuration migrations are worth minimizing ([v2 migration](https://press.fumadocs.dev/docs/migrate/v2)). |
| [Nextra](https://nextra.site/docs) | Documentation layouts/search and ecosystem integration | Next/MDX stack; no need to impose it for ordinary docs. |
| [Sphinx](https://www.sphinx-doc.org/en/master/usage/extensions/index.html) | Cross-references, autodoc, multi-format output and extensions | Do not replicate language-specific reference generation; accept imported generated Markdown/pages. |
| [Hugo](https://gohugo.io/about/features/) / [Eleventy](https://www.11ty.dev/docs/why/) | Portable static output, themes/modules, separation of content from frontend runtime | General-purpose generators leave documentation-specific experience to themes/configuration; offer excellent defaults for technical docs. |
| [Gatsby](https://www.gatsbyjs.com/docs/) / [WordPress](https://wordpress.org/about/requirements/) | Reusable data-source adapters, plugins and themes; WordPress demonstrates customization at scale | Don't import GraphQL/React, server/database or admin dashboard complexity merely to document a package. |
| [Mintlify](https://www.mintlify.com/library/mintlify-content-ownership) | Polished out-of-box reading UX, API and editorial workflows | Git-owned content and [self-hosting options](https://www.mintlify.com/library/mintlify-self-hosting) exist; do not claim lock-in. Lume Docs can distinguish itself through free, local, portable generation without service dependency. |

Compare the MVP against Starlight and Docusaurus using the same actual docs corpus before making competitive claims. Benchmarks are **pending**, not results.

## 3. Existing code is the starting point

**Verified source:** Lume.js at [d03d08b](https://github.com/sathvikc/lume-js/commit/d03d08b05336e83635b9eafefc8f39daddde182f) has package metadata 2.7.0, 47 current documentation pages (46 listed pages plus intro), 11 explicitly listed runnable examples and 46 legacy redirects (45 old doc slugs plus /compare). These are inspected source facts, not a publication assertion. [site/build.js](https://github.com/sathvikc/lume-js/blob/d03d08b05336e83635b9eafefc8f39daddde182f/site/build.js) already performs most of a useful docs build:

- Reads Markdown and an ordered manifest; builds versioned routes from Git tags and the working tree.
- Renders GFM using Marked and selected highlight.js languages at build time, preserving GitHub-like heading IDs, version-aware relative links, table-of-contents and prev/next navigation.
- Generates version-specific title/heading search JSON, a changelog index, canonical metadata, sitemap/robots, 404, .nojekyll and legacy redirects.
- Copies front-end assets, owned examples and library modules; offers downloadable examples with pinned library versions; publishes machine-readable llms.txt and llms-full.txt.

Inspect and extract contractual responsibilities, not blind copies:

| Proven source | Proposed generalization |
|---|---|
| [site/lib/markdown.js](https://github.com/sathvikc/lume-js/blob/d03d08b05336e83635b9eafefc8f39daddde182f/site/lib/markdown.js) | Generic parser renderer, safe output and consistent heading IDs. Move repo-specific comment/footer stripping into an optional compatibility transform. |
| [site/lib/nav.js](https://github.com/sathvikc/lume-js/blob/d03d08b05336e83635b9eafefc8f39daddde182f/site/lib/nav.js) | Deterministic auto-navigation plus explicit manifest; generic intro path and metadata, no project-specific folder names in core. |
| [site/lib/versions.js](https://github.com/sathvikc/lume-js/blob/d03d08b05336e83635b9eafefc8f39daddde182f/site/lib/versions.js) | ContentSource abstraction and explicit version policy. Current implementation only accepts stable vX.Y.Z with major >=1; does not cover prerelease projects. |
| [site/templates/layout.js](https://github.com/sathvikc/lume-js/blob/d03d08b05336e83635b9eafefc8f39daddde182f/site/templates/layout.js) and templates | Build-only default theme using Lume-SSR; generic branding/metadata, layouts and named slots. Remove hard-coded analytics, CSP unsafe-inline default and shared preference key. |
| [site/client/search.js](https://github.com/sathvikc/lume-js/blob/d03d08b05336e83635b9eafefc8f39daddde182f/site/client/search.js) | Small local search baseline; full-text adapter later, no search server or account. Lazy index load, keyboard interactions and retry/error states. |
| [site/lib/example-source.js](https://github.com/sathvikc/lume-js/blob/d03d08b05336e83635b9eafefc8f39daddde182f/site/lib/example-source.js) | Optional examples adapter for source files/static demos, pinned versions, correct URLs and downloadable source, not product-specific code in generator. |
| [site/serve.js](https://github.com/sathvikc/lume-js/blob/d03d08b05336e83635b9eafefc8f39daddde182f/site/serve.js) | Static preview, directory/index handling and safe 404; harden filesystem containment/URL parsing rather than copy simple path-prefix check. |

**Second corpus:** [Lume-SSR alpha.9](https://github.com/sathvikc/lume-ssr/blob/ada362bd1fa54a833d03319b54811627f8b2d1e7/package.json) is a standalone pre-1.0 renderer. It has four packed user guides plus root README, SECURITY, CHANGELOG and two examples; no docs/README.md. Its [inventory example](https://github.com/sathvikc/lume-ssr/blob/ada362bd1fa54a833d03319b54811627f8b2d1e7/examples/inventory/README.md) needs a local HTTP server. A static docs site should present code and run instructions, not fake a live deployed backend. Render using its public h()/render APIs at build time; no JSX compilation required for default content authors. Use a pinned locally packed exact alpha until the owner publishes appropriate package version; never depend on historical registry latest for that alpha. Default output remains ordinary HTML, not a streaming server.

## 4. Proposed public experience

Make one simple installation path work before adding modes. Proposed package name and APIs below are not yet committed to registry or source.

    npm create lume-docs@<pinned-prerelease>     # optional scaffold, can defer
    # or install the CLI and initialize in a package repository:
    npm install -D lume-docs@<pinned-prerelease>
    npx lume-docs init
    npx lume-docs dev
    npx lume-docs build
    npx lume-docs preview
    npx lume-docs check

- init writes a minimal config and example only after explicit invocation, refuses to replace existing files.
- dev rebuilds and serves a local preview on change; full rebuild first, coalesce changes. No hot-reload engine required, optional browser reload later.
- build generates the static output and validates it; nonzero exit for errors.
- preview serves the last successful local build with correct status and relative paths, loopback by default.
- check discovers broken links, duplicate slugs/anchors, invalid metadata, missing source and route collisions without mutating content or requiring a host. Can optionally construct output in staging for complete validation.
- Do not make deploy a credentialed action in early releases. Generate or document a workflow template; the owner controls publishing.

Minimal **lume.config.mjs** example (provisional):

    import { defineConfig } from 'lume-docs';

    export default defineConfig({
      title: 'My package',
      source: 'docs',
      base: '/my-package/',
      siteUrl: 'https://example.github.io/my-package/',
      outDir: 'dist-docs',
      nav: 'auto',
      theme: { name: 'default', colors: { accent: '#2563eb' } },
    });

Advanced config adds explicit route mappings to README and changelog, grouped navigation, edit/source references, version descriptors, redirects, static assets and plugins. Resolve relative paths against config root (not implicit working directory); normalized site URL and base must agree. Default base /, local docs directory, generated navigation, default theme and no plugins. Treat absent production siteUrl as no canonical/sitemap absolute URLs; do not invent hostnames. No JavaScript syntax in Markdown for basic features. JSON-compatible metadata and validated frontmatter can be added without changing ordinary GitHub-readable Markdown.

## 5. Architecture and boundaries

Start with a single ESM package and a clean internal dependency graph. Avoid a monorepo until separately released packages solve real problems. Source language JS with checked types/declarations or TypeScript compiled to Node ESM. Users need one Node build tool dependency, not a frontend compiler.

    cli / public build(), check()
          |
    validate and normalize config
          |
    ContentSource  ---> source metadata / normalized Page records
          |
    discover + route/place IDs  ---> validated immutable site graph
          |
    parse/transform Markdown + headings
          |
    resolve and validate links/fragments, generate nav and TOC
          |
    theme renderer (Lume-SSR build-time adapter)
          |
    stage static HTML/assets, search + metadata + redirects
          |
    final artifact/link checks --> safe commit of output

Suggested directories:

    src/cli/
    src/core/           config, graph, routes, build, diagnostics
    src/content/        directory source + Markdown parser/renderer
    src/themes/default/ layouts, components, CSS tokens, accessibility
    src/client/         optional small native modules / Lume.js adapters
    src/extensions/     documented build hooks, optional adapters
    tests/              unit, fixture integration, packed consumer, browser
    docs/               product's own initial Markdown content

### Source and normalized graph

Do not bake Git, GitHub, npm or docs/README.md into core. Source adapter interface should be small and testable (illustrative types):

    interface ContentSource {
      id: string;
      list(): Promise<SourceEntry[]>;
      read(entry: SourceEntry): Promise<string>;
      sourceUrl?(entry: SourceEntry): string | undefined;
    }

    interface SourceEntry {
      file: string;     // normalized source-relative path
      version?: string;
      language?: string;
      revision?: string; // exact commit/tag identity when applicable
    }

    interface Page {
      id: string;       // stable logical identity (e.g. guide/install)
      route: string;    // normalized site-relative route, not output path
      title: string;
      description?: string;
      source: SourceEntry;
      headings: ReadonlyArray<{ id: string; text: string; level: number }>;
      // Renderable content passed via opaque trusted/sanitized fragment.
    }

Directory adapter first. Discover *.md predictably, explicit inclusion/exclusion and route overrides; source order is deterministic. Auto-nav from directories and metadata, explicit nav groups and order override it. Use README.md or index.md as directory index when configured; otherwise reject conflicts. Keep titles and headings separate from IDs. Match GitHub anchor compatibility for migrated files; define collision behavior, Unicode/encoding and duplicate/lowercase rules. Preserve logical page IDs across versions/languages; routes may differ. Resolve ordinary relative Markdown links/fragments to same version and language, validate destination and known anchors. Explicit fallback to source URL when link intentionally references repo files outside page graph. Don't silently convert unresolved internal links to GitHub links and call build successful.

Build graph owns pages, versions, routes, aliases, headings and staged asset destinations. Before rendering, validate global route/output collision (case-insensitive portability included), duplicate IDs, redirects shadowing pages, loops, invalid metadata, file escape, broken links and missing anchors. Freeze or expose read-only graph before render. Structured diagnostic includes source file, line if available, code, severity and action; fail clearly.

### Markdown and content trust

Use proven CommonMark/GFM-capable parser (initial candidate: existing Marked and selected highlight.js grammars) instead of a new parser. [Marked explicitly does not sanitize HTML](https://marked.js.org/). Escape/disable raw HTML by default, validate decoded URL schemes and sanitize permitted tags/attributes through a proven allowlist if supporting HTML. Preserve normal inline code/fenced XML/script text as escaped characters. Never treat arbitrary input as trusted SafeString, attribute/event handlers or runnable script. Explicit trusted local Markdown HTML is a separate opt-in mode with prominently described boundary; raw HTML plugin must not silently bypass safety for ordinary content.

Default articles, headings and metadata built via typed h() or precompiled theme functions. Use Lume-SSR raw markup only at a reviewed boundary for sanitized Markdown, not direct user input or public theme API's implicit string. Code examples are inert by default; deliberately runnable author-owned demos have separate asset/trust settings. Do not evaluate arbitrary MDX or JS frontmatter. If later adding MDX, it is trusted code and build-time execution, never a safe format for untrusted submissions. No automatic remote fetching or loading third-party scripts. Config and plugins are ordinary trusted Node code with process privileges, not sandboxed; warn explicitly. In a future hosted build service this trust model requires isolation outside the library.

## 6. Default theme and extensions

### Theme requirements

Responsive site title/navigation, accessible mobile sidebar, breadcrumbs, semantic article structure, TOC, next/previous, external-link/source/edit actions, code blocks with copy, tables with overflow, light/dark/system preferences, syntax highlighting, search, no third-party analytics by default. Native HTML/CSS and links are primary; JavaScript enhances controls only. Degrade gracefully with JavaScript disabled and when search fails. Avoid forcing custom JS on every page.

Theme contract should offer stable CSS custom properties (color/spacing/font/layout), documented layout slots and semantic page/site models; start with token and slot overrides before full theme replacement. Do not leak internal renderer types, require JSX in author projects, or enable uncontrolled string injection. Default theme uses Lume-SSR at build time. If Lume.js helps small independent browser interactions (e.g., keyboard search state), serve the smallest appropriate pinned entry; no mandatory client-side tree rendering or hydration. Native relative ESM assets preferred over import maps unless necessary. CSP using external scripts or deliberate hashes; avoid unsafe-inline/eval defaults. Namespaced local preferences and accessible fallback. No generic theme registry yet.

### Extension API (provisional, stabilize after two real use cases)

    definePlugin({
      name: 'example-pages',
      addPages(context) { /* registered source/page inputs */ },
      transformMarkdown(tokens, page) { /* pure token transformations */ },
      emitAssets(context) { /* validated relative output destinations */ },
    });

Separate theme and search adapters from general hooks so extension author knows the input/output contract. Phase order and plugin array ordering are explicit, unique names required, hooks await async results, errors report plugin+phase+source. Hooks create content before graph validation; no mutation of frozen graph from rendering/emission phases. Asset API reserves/validates normalized output-relative paths and catches collision. Trusted plugins can deliberately execute code, but do not present it as sandbox security. Document disposal for dev watcher-generated resources. No runtime plugin registry, arbitrary lifecycle magic, marketplace or automatic network installation.

Potential first-party extensions after proven demand: changelog, version source, Pagefind full-text search, TypeDoc-generated Markdown, OpenAPI rendered reference, examples source/download, machine-readable docs. Start with initial title/heading search index (existing working code) for MVP, then [Pagefind](https://pagefind.app/) as optional post-build indexing adapter, full-text and chunked retrieval with static deployment; version/language scoping prevents mixed results. Do not reinvent search engine. Keyboard focus, Enter/Escape/arrows, selection and request failure/retry must be tested. A site with zero pages still produces a useful diagnostic, not a broken app.

## 7. Versioning and migration

Versioning is an explicit policy over ContentSource descriptors, never an inference from the package registry or a hardcoded requirement for stable tags:

    { label: 'latest', ref: '<stable-commit>', prefix: 'docs/', kind: 'latest' }
    { label: 'next',   ref: '<working-tree>',  prefix: 'docs/next/', kind: 'next' }
    { label: '2.6',    ref: '<tag-commit>',    prefix: 'docs/2.6/', kind: 'older' }
    { label: '0.1.0-alpha.9', ref: '<exact-commit>', prefix: 'docs/', kind: 'prerelease' }

These descriptor examples are separate policies; a single site cannot have duplicate prefixes. Directory/worktree default for brand-new project, explicit opt-in Git snapshots with exact tags or commits and valid refs. Preserve explicit prerelease labels, do not make unstable alpha the default stable release, and never guess npm latest. Old version content/source links must come from its immutable revision. Avoid copying one full folder per release by default; select retained versions deliberately, e.g. latest patch per major/minor for Lume.js's existing routes. Do not prune or redirect history without explicit policy. Cross-version picker tries matching logical page ID, falls back to selected version entry with clear label. Search indexes scoped by version and language. Never claim live demos are version-specific unless they actually load the same version; pin examples or present source-only with label.

Lume.js migration acceptance inventory: /lume-js/docs/, /docs/next/, /docs/<major.minor>/ under base, current and historical docs anchors, 45 prior doc slugs plus /compare (46 aliases), /examples/<slug>/, /examples/<slug>/source.txt, changelog, version selector, machine-readable docs. Compare exact baseline output and generated URLs with a separate preview build (no user-visible change until owner approves). Preserve original Markdown and route source metadata; any content edits are separate work. Built-in [Pages workflow](https://github.com/sathvikc/lume-js/blob/d03d08b05336e83635b9eafefc8f39daddde182f/.github/workflows/gh-pages.yml) already fetches all Git tags and distinguishes release deployment from pre-tag pushes; a generic deployment template must not silently change that policy.

## 8. Static output, reproducibility and deployment

Build produces a self-contained static directory: index.html per route, assets/, search index, 404.html, redirects (link + static fallback, correct relative URLs), sitemap/robots for configured canonical URL, .nojekyll as needed, optional machine-readable manifest. Use stable path and content ordering, deterministic hashing, no wall clock timestamp unless explicitly configured/reproducible via source revision, no network in normal builds, exact pinned dependencies. Preserve all source files. Output URL/base separate from filesystem path. Test / and /my-package/ path prefix, nested page relative asset links and canonical metadata. Validate absolute and percent-encoded links, Unicode/anchors, collisions on case-insensitive filesystems; do not rewrite external URLs blindly.

Secure filesystem handling: resolve against configured root; reject output paths that equal or overlap content/repo root or escape configured location; canonicalize/contain relative asset output, reject symlink escapes, malformed URL encodings and traversal. Do not recursively delete arbitrary caller paths. Stage fresh output in dedicated sibling directory, validate before replacing generator-owned destination (same-filesystem rename when supported, rollback on failure if old output existed), leave last valid build on error. Preview local path containment is canonical, never naive startsWith; real file/directory checks, safe 404, no path listing or secret files. Dev watch changes scoped to content/config/assets, coalesced and no output polling/rebuild loop.

Deployment is portable static files. [GitHub Pages official workflow guidance](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) supports build artifact upload/deploy; Pages needs repository settings/permissions configured by owner, base path handling and .nojekyll when appropriate. Provide a documented template, then adapters/docs for other static hosts rather than integrating cloud credentials. All builds/test/deploy review local first; no automatic tag, npm publish, repo transfer, PR, merge or deployment.

## 9. Milestones: sequential, each shippable and testable

The version labels below are proposals for internal prerelease milestones, not release authorization.

| Milestone | Minimal implementation | Exit criteria |
|---|---|---|
| 0.1.0-alpha.1: own documentation | Directory source, config/CLI, route graph and safe Markdown, default theme, nav/TOC/prev-next, static metadata, title/heading search, diagnostics, check/build/preview; product's own three-plus-page docs | Fresh consumer installs pinned local pack and generates site from Markdown/config (no custom page code); all internal links and anchors valid; keyboard + 320px + no-JS readability; root/subpath fixtures; deterministic build; safe malicious-content/output fixture passes. |
| 0.1.0-alpha.2: SSR docs | Configurable root README/security/changelog, explicit prerelease labels/source links, example/source instructions; own site still builds | Build the exact SSR alpha.9 corpus, no dependency on historical latest, guide links and source refs correct. Static demo policy explicit; server-requiring examples link correct local instructions; no deployed backend. |
| 0.1.0-alpha.3: Lume.js migration | Git version descriptor adapter and manifest, legacy redirects, version search and pinned static examples, optional machine-readable docs adapter | Preview both builds; old/new route/anchor inventory, examples/downloads and retained history parity, tests against /lume-js/ and /, no rewritten library code, no deployment. |
| 0.1.0-alpha.4: customization | CSS/slot theme override, two official plugins proving extension seams (e.g. generated changelog and examples, optionally Pagefind), deployment template and docs | Two independent consumers use same package, no fork/private internal access; plugin order/error/collision/unsafe path fixtures; custom theme retains keyboard/no-JS semantics, isolated search and static self-contained deploy. |

Do not force alpha.1 to implement all alpha.4 features. Prioritize one end-to-end product over a hundred empty interfaces.

### Required acceptance tests and measure gates

- **Unit:** config/schema and source normalization; slug/Unicode/duplicate ID behavior, relative links and fragments, nav ordering, version policy, redirect loops; parser/escape/URL allowlist; deterministic metadata; diagnostics.
- **Integration:** fresh npm pack/install in isolated consumer; build fixture at / and nested base; exact output inventory and no broken links, no missing assets, old content/version refs; malicious Markdown, paths/symlinks, colliding assets and bad plugin fail safely; atomic output leaves old valid artifact untouched; no source modification.
- **Browser:** Chromium and Firefox minimum; WebKit where environment supports it. Navigate with keyboard, screen reader semantic audit, mobile 320px/no horizontal overflow except code/table scroll containers, light/dark/system preference, TOC focus, search error/offline/no results/keyboard, fenced example cannot execute markup, JS-disabled reading/navigating, accessible contrast and focus (aim WCAG AA; automated scan is not certification).
- **Regression:** compare exact original Lume.js release route and anchor inventories, old redirects, pinned source/download fixtures, no accidental URL change. Exercise SSR content as separate fixture.
- **Build integrity:** two clean builds with same source/config/tool versions produce identical file hashes; no runtime dependencies on hosting service; no hidden network, CDN or analytics calls. Verify static output with real local HTTP server.
- **Measurements:** record setup time and required files/config lines for fresh user; cold and single-content-change build times, peak RSS, output bytes; actual transferred gz/Brotli JS and requests before interaction (content-only page should require zero JS for reading/navigation); lazy search bytes and latency/relevance; repeated builds and accessibility results. Compare same corpus, same host/tool versions and browser conditions with Starlight and Docusaurus; distinguish static output size from installed dependency size and build-time vs browser runtime. Report median/p95 and sample variance, not handpicked timing. Set concrete budgets from measured baseline (avoid speed/zero-JS claims before testing). Prioritize no broken links, no mandatory browser runtime, usability and deterministic output over arbitrary microbenchmark targets.

## 10. Decision records, unresolved choices and agent instructions

Before code, write concise architecture decision records in the project for accepted tradeoffs, prototypes, measured evidence, rejected alternatives and migration implications. Treat this blueprint as a proposed direction, not immutable specification.

Open choices to settle with small proof:
1. Package and executable name availability; do not publish or rename without owner authorization.
2. Marked with safe renderer/sanitizer versus another parser with portable AST; use proven parser, preserve GitHub-readable source and secure default. Measure highlighting footprint and parse correctness before swapping.
3. Public theme contract: tokens + slots versus fully custom renderer; prove two real overrides, isolate rendering from public internal types.
4. Directory config metadata: JSON-compatible frontmatter versus manifest+basic metadata; auto-nav first, explicit stable route mapping; no mandatory DSL.
5. Search: existing lazy heading index for initial corpus vs optional Pagefind full-text when reader need warrants. Evaluate relevance, transfer and scaling.
6. Version source: read exact git objects without modifying checkout; make latest/next/prerelease policies explicit; stable aliases and compatibility imports rather than guessing tags.
7. Pin Lume-SSR alpha while upstream unpublished, minimize coupling; whether native module or Lume.js enhancement is cleaner for each widget. Don't inflate core generator just to dogfood.

Local coding agent: begin by reading the actual current repositories and confirming refs/metadata, not assuming they remain as inspected. Use a fresh implementation branch only when authorized; keep work in small atomic commits, tests for every public behavior and documentation of critical decisions. State exactly which proposed milestone and acceptance tests are covered. Verify packed consumer and real static/browser entry point. Do not tag, release, publish, deploy, transfer, merge, rename or modify existing product repos unless explicitly directed. Never claim tests, migration, performance, or deployment that haven't happened. If evidence contradicts the blueprint, write the competing options and decide the smallest sound slice before coding.
