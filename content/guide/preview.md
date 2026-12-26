---
title: Preview and publish
description: Edit locally, validate a build, and publish the generated files.
---

## Edit with watched preview

```sh
npx lume-docs preview --watch
```

Watch builds and serves the site locally, then rebuilds when Markdown, configured assets or linked code example files change. Open reading pages automatically reload after a successful rebuild. This is a normal full-page reload, not hot module replacement. Search, trusted demos, redirects and error pages keep their stricter security policies; refresh those manually. Without JavaScript, refresh any page manually. The reload helper is served only by watched preview and is never written to the static files.

Watch reuses parsed plain Markdown when its text has not changed, within a small in-memory cache. It still checks every page and link before replacing the site. If a file is invalid, the last good build stays available. Fix the error shown in the terminal. Preview briefly waits rather than showing a false missing page while a completed build replaces its output. If it reports that preview is temporarily unavailable, refresh after the build finishes. Restart preview after changing config or its imports.

To use a different port:

```sh
npx lume-docs preview 4180 --watch
```

## Serve pages on request (optional)

```sh
npx lume-docs serve
```

This local Node server validates and loads your project once, then renders reading pages when requested. It does not build or write `dist-docs/`. The HTML and optional search and copy controls are the same as in a static build. Restart the server after changing sources or config; use watched preview for editing.

The server binds to loopback only. It is useful for trying request-time rendering, not a public production host, live data or authentication service. Use `build` for ordinary publishing; static files avoid the server's startup, memory and per-request work.

Use `npx lume-docs serve 4180` for another local port, or port 0 to choose a free one. For repeated requests to selected pages, the [Node API](../reference/api.md#serveconfig-cwd-options) can also prerender exact routes at startup without changing the static build.

## Build before publishing

```sh
npx lume-docs check
npx lume-docs build
```

`check` validates without writing the site. `build` safely stages and replaces its own output directory only. Do not aim it at an existing unrelated site or source directory.

## Set the deployment base

Choose a base matching the URL where the generated files will be served:

| Where you host | Configuration |
| --- | --- |
| A domain's root | `base: '/'` |
| A project URL ending in /my-package/ | `base: '/my-package/'` |

The build adds the prefix to links and assets. Do not put another base directory inside `dist-docs/`.

For canonical URLs and a sitemap, set `siteUrl` to your real production URL ending in that base and `sitemap: true`.

## Publish with a static host

1. Run a clean build with the correct base and production URL (if known).
2. Review the generated site, including navigation and assets at the target base.
3. Upload the contents of `dist-docs/` to your static host. GitHub Pages can serve its output using the included `.nojekyll` file.
4. Configure the host's custom 404 behavior if you use legacy SPA compatibility or want the generated fallback page.
5. Confirm the published paths and assets. Submit the sitemap manually if you enabled it.

Lume Docs does not deploy or configure hosts. Never publish a draft or watched build.

## Build this website

From the Lume Docs repository:

```sh
npm ci
npm run check
npm run build
npm run preview
```

The self-host config defaults to root. To test the repository's intended GitHub Pages-style subpath locally (without publishing):

```sh
LUME_DOCS_BASE=/lume-docs/ npm run build
LUME_DOCS_BASE=/lume-docs/ npm run preview
```

Use the same base for build and preview. This checkout config also accepts `LUME_DOCS_SITE_URL` for a real deployment; these are not built-in Lume Docs environment variables.

[Detailed reference on GitHub](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/docs/reference/configuration.md).


## Help readers recover from a missing page

Lume Docs writes a `404.html` page. It has a link to the configured documentation entry, a search link if enabled there, and links to the explicit collection entries when you have multiple versions or languages. It does not guess a replacement URL. Local preview returns this page with HTTP 404 for valid missing paths, including deep URLs and project subpaths.

Configure your production host to use the generated file for failed page requests while preserving HTTP 404. [GitHub Pages supports a custom 404 page](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-custom-404-page-for-your-github-pages-site); other hosts differ. The single fallback uses the entry collection's messages and links, not the missing URL's presumed language. Explicit [redirects](navigation.md) remain the way to preserve known old routes; the separate legacy SPA compatibility mode keeps its existing behavior.
