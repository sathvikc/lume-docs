---
title: Preview and publish
description: Edit locally, validate a build, and publish the generated files.
---

## Edit with watched preview

```sh
npx lume-docs preview --watch
```

Edit a Markdown page and save. Watch rebuilds the site and reloads open reading pages. It also watches configured assets and linked code files.

Refresh search, trusted demos, redirects and error pages yourself. With JavaScript off, refresh every page yourself. The reload script never ships with the static site.

If an edit breaks a page or link, watch keeps serving the last good build. Fix the error shown in the terminal. If preview says it is temporarily unavailable, refresh after the build finishes.

Restart watch if you change your config or one of its imports. Watch caches unchanged Markdown but checks all pages and links before replacing the site.

To use a different port:

```sh
npx lume-docs preview 4180 --watch
```

## Serve pages on request (optional)

```sh
npx lume-docs serve
```

Use `serve` to try rendering on request. It loads and checks the project at startup, then renders reading pages as you open them. It gives you the same HTML, search and copy controls as a static build without writing `dist-docs/`. To see edits, restart it or use watched preview instead.

Only this computer can connect. To publish a public site, run `build` and upload the static files. The local server is not a production host and does not fetch live data or handle logins.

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

When a reader opens a missing page, local preview returns the generated `404.html` with HTTP 404. It links to the docs home, any configured collection homes and search if it is enabled there. It does not guess which page the reader meant.

Tell your host to use this page for missing URLs and keep HTTP 404. [GitHub Pages supports this](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-custom-404-page-for-your-github-pages-site); other hosts differ. The fallback uses the entry collection’s language and links. Use [redirects](navigation.md) for known old URLs. Legacy SPA fallback is separate.
