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

Deploy the contents of `dist-docs` at your base path. For the domain root use `base: '/'`. Optional `siteUrl` is the full production URL ending at that base; it adds absolute canonical links to documents and redirect pages. It does not change local navigation or preview URLs.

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

`lume-docs check` validates without writing output. The generator rejects unsafe links, symlinks and overlapping paths, and only replaces builds that it previously marked as its own. Builds are exclusive per project. If an interrupted build leaves a lock, confirm no build is running before removing `.lume-build-lock/`. If a conflicting output appears during replacement, the previous site is preserved in a recovery directory named in the error. These checks protect ordinary project changes, not a hostile process modifying files during a build. Config is trusted executable JavaScript. Raw Markdown HTML is disabled except the [restricted disclosure pattern](navigation.md#keep-existing-routes); fenced code is text. External links are not downloaded.

## Language and reading direction

`lang` sets the HTML language of documentation pages. It defaults to `en`. Lume Docs canonicalizes tags using `Intl.getCanonicalLocales`, such as `FR-ca` to `fr-CA`. `dir` accepts `ltr` or `rtl`; omit it to leave the HTML direction unspecified. This is an explicit setting, not automatic detection. Both options are independently inherited by collections and can be overridden.

Authors supply their own translated titles, navigation labels, theme links, footer and content. The generated search page remains English and marks result entries with their collection's language and explicit direction. Fixed English leaf labels (skip, search, source, browse, outline, callout label and version fallback suffix) are marked English and LTR when surrounding content is non-English or explicitly RTL. This does not relabel authored content or collection names. Other built-in labels, including landmark names and search controls, remain untranslated; the generated 404 and redirect shells remain English. No translated equivalents, automatic locale routes, hreflang or full visual/accessible RTL theme are claimed. For Japanese and other text without spaces, see the opt-in [word fallback](search.md). Code blocks on explicit RTL pages are marked LTR. See the [configuration guide](../../content/reference.md#docs-in-another-language).
