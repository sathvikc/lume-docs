# Rendering choices: one documentation model

**Status:** the "Next" stage in the sequence table below shipped as the optional local `serve` command and API in 0.40.0. 0.41.0 added in-memory startup prerender, a partial step toward "Then". The rest of the table is still research.

**0.41.0 update:** the optional local API also accepts selected exact reading routes for startup prerender. This is in-memory precomputation, not build-time split deployment.

**0.40.0 update:** the first optional [loopback request-time server](../reference/serve.md) implements the proven shared graph and renderer. Static build remains the default; the proposed build-time per-route config, CSR, cache/revalidation and production adapters below are still research, not supported options.

**Recommendation (research, December 26, 2026):** keep static HTML as the default. Add an optional request-time Node adapter only after the same content graph, layout and emitted assets can be shared by both paths. Do not make ordinary documentation depend on JavaScript or add separate SSG, SSR, CSR and hybrid implementations. The small [request-time feasibility proof](../../benchmark/rendering-modes/README.md) uses the actual 0.39.2 generator and Lume SSR renderer; no new production configuration or server is included.

## What the choices mean

The same Markdown, links, routes, headings and theme must work whichever delivery path is selected. Rendering **when**, client behavior and deployment **where** are separate decisions.

| Approach | What a reader receives | Best use for docs | Decision |
| --- | --- | --- | --- |
| SSG / build-time prerender | Complete HTML files | Public package docs, releases, reference, tutorials, guides | Default; no Node server or reader JavaScript |
| Request-time SSR | Complete HTML for each HTTP request | Embed docs in an existing Node service; genuinely request-dependent public data or authorization | Optional next step; do not assume fresher content from the same snapshot |
| Selective prerender / hybrid | Some complete HTML files, other routes served on demand | Keep stable versions static, select a live reference/status page for server delivery | Derive from per-route choices; no extra rendering engine |
| CSR | Browser software builds the content from a shell and data | A private interactive explorer that cannot reasonably be delivered as reading HTML | Defer until a real need; no default CSR reading pages |
| Progressive client enhancement | Complete HTML; small script binds existing controls | Existing search, copy, reviewed examples; future optional live controls | Already partly implemented with Lume.js; not the same as CSR |
| ISR / revalidation | Cached HTML regenerated after expiration or explicit invalidation | Public docs with frequent, independently validated updates | Later; needs an explicit data source and a coherent cache policy |
| Partial prerender / server streaming | Static shell or early HTML, dynamic content arrives later | A measured blocking live panel or large generated report | Later; core readable content must remain present without JavaScript |
| Client/server islands | Isolated interactive portions or deferred server-generated fragments | Explicit enhanced example, optional live widget | Evaluate per widget; never hide essential reading behind a client request |
| Hydration / resumability | Browser restores state or attaches to rendered HTML | Complex interactive applications, not ordinary docs | Lume bindings reuse native DOM already; no implicit whole-page hydration or claim of resumability |
| Edge deployment | The same handler executes near the reader on a different runtime | An existing host needs request-time pages at the edge | Adapter choice, not rendering mode; validate the actual platform first |

## What established frameworks teach

These are documented capabilities and design patterns, not a comparison of measured speed.

- [Astro on-demand rendering](https://docs.astro.build/en/guides/on-demand-rendering/) defaults to static pages, with server adapters and opt-in request-time routes. [Starlight setup](https://starlight.astro.build/manual-setup/) keeps its docs prerendered unless configured otherwise, even with an SSR adapter. This is closest to our use case. Its [configuration](https://starlight.astro.build/reference/configuration/) also separates Pagefind availability from on-demand rendering. Do not silently promise that a build-time index knows unbuilt live content.
- [Astro islands](https://docs.astro.build/en/concepts/islands/) limits browser hydration to interactive components; [server islands](https://docs.astro.build/en/guides/server-islands/) fetch deferred server fragments independently. Keep an HTML fallback and avoid making article text depend on a dynamic island. The existing trusted iframe is an isolation mechanism, not an Astro server island.
- [SvelteKit page options](https://svelte.dev/docs/kit/page-options) independently controls prerendering, SSR and CSR, with per-route inheritance. It demonstrates why one global mode cannot describe every page. Copy the separation, not the entire client routing model.
- [Nuxt rendering modes](https://learn.nuxt.com/en/concepts/rendering-modes) separates universal rendering, CSR and route-specific hybrid rules. Explicit exact route or collection choices suffice for Docs; avoid a framework-sized pattern language and adapter-dependent cache semantics initially.
- [Next.js ISR](https://nextjs.org/docs/app/guides/incremental-static-regeneration) caches generated results and supports timed or explicit regeneration; its [public-page example](https://nextjs.org/docs/app/guides/public-static-pages) separates an early prerendered shell from slow dynamic content. [Self-hosting](https://nextjs.org/docs/app/guides/self-hosting) documents persistent and shared cache concerns. These solve different problems from rendering a frozen Markdown snapshot on every request.
- [VitePress](https://vitepress.dev/guide/what-is-vitepress) delivers prerendered HTML initially, then uses a client router for subsequent navigation. A similar optional navigation enhancement might improve perceived transitions, but would need scroll/focus/history, fragment, errors, accessibility and transfer measurements against native links. It is not CSR-only delivery. [Routing](https://vitepress.dev/guide/routing) still fixes possible page paths at build time.
- [Qwik resumability](https://qwik.dev/docs/concepts/resumable/) serializes enough execution information to resume without replaying a component tree. Lume.js's direct bindings are a simpler fit for today's isolated controls; they are not resumability. A new serializer, compiler and execution model would be a separate upstream research project.
- [Astro live content collections](https://docs.astro.build/en/guides/content-collections/) distinguishes live loaders from build-time data. A Docs request-time renderer alone is not a live source loader. The first adapter should keep the existing trusted local source and validation contract.

## Proposed author interface

Names below are proposals, not supported settings. The existing config remains valid. Do not introduce a second routing language or silently opt in to server code.

```js
// Current default: no setting needed.
export default {
  // render: 'ssg'
};
```

```js
// Possible future explicit request-time delivery.
export default {
  render: 'ssr',
  adapter: 'node'
};
```

```js
// Possible hybrid: immutable docs are static, one exact route is on demand.
export default {
  render: 'ssg',
  adapter: 'node',
  routeRendering: {
    '/reference/live-status/': 'ssr'
  }
};
```

A collection could optionally specify the same `render` choice, with an exact route override winning over collection then site default. If only SSG is used, no adapter is needed. The presence of SSR requires a server-capable target and a server artifact; a static-only deployment command should reject it clearly rather than silently omit routes. Hybrid is the resulting mix, not a fourth route type. Prerendering a selected route simply means selecting SSG for it. Initially only `ssg` and `ssr` are defensible. Reserve a later explicit CSR exception for a real interactive use case with a meaningful fallback; do not expose a no-op or pretend it is implemented. Do not add a global `hydrate` flag: existing optional controls should not change mode or acquire global JS.

This keeps the default setup trivial, allows predictable collection-wide choices and exact exceptions, and avoids glob/regex precedence, undocumented frontmatter execution, or complicated mode combinations. Validate unknown values, missing routes, duplicate overrides, redirects/search/assets mistaken for reading pages, locale/version mismatches and unavailable adapters before output. Test the CLI and types only after deciding the public contract.

## Shared implementation model

Current `prepare` already normalizes trusted config, validates and resolves the complete route graph, fixes corresponding headings and links, and prepares the sanitized article trees, navigation, search, assets, redirects and metadata. `layout` renders a reading page with Lume SSR; current build writes each rendered page and shared output files to a private staging directory. The research proof exposes these exact private functions in a disposable copy of the installed package. It does not add an API or fork the renderer.

The next possible refactor is internal:

1. Prepare one immutable **generation**: validated routes, sanitized trees, resolved metadata/links, selected theme, asset bytes/references, search index, redirects and site-wide metadata. No request input is part of that generation. Reject if validation fails.
2. Produce one route plan (known path, kind, status, render policy, reference to the relevant generation). One shared reading renderer calls Lume SSR. Build writes the planned HTML and shared resources. A server adapter renders only explicitly request-time routes and serves or delegates prerendered files. Never parse arbitrary paths or evaluate config/Markdown in response to a request.
3. Preserve an atomic output/generation swap. Active requests can finish on their old validated snapshot. No shared mutable request data in layout, global Lume SSR plugins or Lume.js stores. Build and startup errors fail closed; failed updates retain last good generation and report why.
4. Keep the current browser controls: Lume.js bindings and keyed lists, native navigation/disclosures, and thin platform APIs for URL/history/clipboard. No client Markdown interpreter, duplicate virtual DOM, arbitrary HTML insertion, or framework hydration requirement. Optional client navigation is a separate experiment with native-link fallback.
5. Only with a real live data use case, design an explicit trusted server-side loader and bounded request context. Decide public vs private before rendering. Do not put credentials, entire config, private data or internal route graphs into browser payloads. Keep Lume SSR standalone; if its existing API is insufficient, isolate the upstream reproduction and fix its owning project only with review. Do not patch Lume.js; record evidence separately.

## Same public contract

- A route has one URL per base/language/version. Preserve existing heading IDs, explicit equivalences, native links, canonical, noindex and hreflang. Production canonical origin comes from validated configuration, not Host or forwarded headers. A missing route returns real HTTP 404; a retired exact local route can use the existing [host redirect rules](../reference/http-redirects.md) and preserve incoming bookmark fragments when supported. Keep generated HTML redirects for static-only hosts. Never permit open redirects or arbitrary file access.
- SSR and SSG return the same readable HTML for the same public generation. No JS-off difference in content, headings, keyboard navigation or search's full static list. The [Google JavaScript search guide](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics) explains why prerendered/server HTML and real statuses help crawlers. Do not claim search ranking or WCAG compliance from automated checks.
- Search remains scoped per version/language, with index generated from the validated public generation. Never put private or unvalidated documents into public search, sitemap, downloads or manifest. A live route that cannot be represented by the frozen index must be explicitly excluded or use a separately proven public update strategy; no silent stale search results.
- Serve the existing CSP-restricted trusted examples and search HTML. Preserve no-external-script assumptions, escape URLs/text, refuse unsafe paths and raw HTML, enforce content-type/nosniff, request limits, ownership and immutable snapshot boundaries. Production adapter needs HTTPS, request limits/timeouts, appropriate host/proxy trust, error handling, logging with secret redaction, dependency/security maintenance and authorization at the actual service boundary. Research loopback server is not a production adapter or access-control system.

## Cache and deployment policy

Static immutable releases can use CDN/file hosting. Version publication, asset names and cache headers must roll coherently; existing assets are not all content-addressed, so do not mark them permanently immutable across releases. A Node adapter initially returns no-store for dynamic routes, with private/no-store for user-specific data. Public caching is explicit and only for request-independent content; never turn on shared caching of credential-dependent results. [RFC 9111](https://www.rfc-editor.org/rfc/rfc9111.html) defines private/no-store, validators, and authenticated shared-cache restrictions. Cache response and generation/locale/version/route together; vary only by validated dimensions.

ISR isn't just a time-to-live. Updating a document can affect links, aliases, page correspondence, navigation, search, sitemap and every page using a theme. First prove generation-level invalidation and atomic replacement; later benchmark a dependency graph and safe per-route regeneration. A multi-instance adapter needs shared/persistent cache strategy, generation identity and lock/coalescing policy, stale-on-error behavior and bounded storage. Reject running a full Markdown rebuild per request. Preview/watch isn't a production cache implementation.

A Node service is the first plausible target because the current generator uses Node filesystem and trusted config at preparation time. An adapter boundary could later accept a Web Request/Response and a validated, deployable snapshot, but that does not make current config or I/O edge-portable. Test actual Worker/Deno/Bun hosts, streaming/backpressure/cancel behavior, cold start, memory limits and asset serving before advertising portability. Static hosting retains the lowest operational burden.

Partial prerender and ordered streaming are separate delivery enhancements. The current pinned Lume SSR build-time closure renders complete documents. Need a real slow, safe public data dependency before adding streaming, preserve readable shell/fallback and handle late failure honestly (status cannot change after headers commit). Client or server islands must have explicit lifecycle, cancellation and CSP boundaries; absent JS must not destroy primary reading. No implicit global hydration, resumability, CDN bindings or generalized CSR runtime.

## Sequence and acceptance

| Stage | Deliverable | Gate |
| --- | --- | --- |
| Now | Research-only actual shared-model SSG/SSR proof | Same complete bytes, routes, statuses, browser controls, security controls; disclose startup/memory costs |
| Next, only if chosen | Internal generation/output-plan extraction; optional Node server adapter | Existing static files byte-identical; real request tests, error/status parity, clear config/TypeScript and installed CLI; no default JS |
| Then | Explicit selective prerender for server target | Same renderer/content model; verify archived/static vs dynamic selection, link/search/version/locale and artifact deployment |
| Later | One actual need (public live data, cached revalidation, client-only tool, optional navigation or streaming) | Prove the user benefit, privacy, accessibility, costs and fallback; do not promise the whole framework checklist |

If the only content is an immutable package manual, continue deploying the existing static files. Request-time generation may enable hosting in an existing server and avoid storing prebuilt reading pages, but it moves work and memory to that server without making the document fresher. It is a compatibility option, not a general performance upgrade. See the measured proof before selecting an implementation stage.
