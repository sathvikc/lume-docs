---
title: Preview and publish
description: Edit locally, validate a build, and publish the generated files.
---

## Edit with watched preview

```sh
npx lume-docs preview --watch
```

Watch builds and serves the site locally, then rebuilds when Markdown, configured assets or linked code example files change. Refresh the browser after each successful rebuild.

If a file is invalid, the last good build stays available. Fix the error shown in the terminal. Restart preview after changing config or its imports.

To use a different port:

```sh
npx lume-docs preview 4180 --watch
```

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
