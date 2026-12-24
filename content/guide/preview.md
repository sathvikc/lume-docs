---
title: Preview and publish
description: Edit locally, validate a build, and publish the generated files.
---

## Edit with watched preview

```sh
npx lume-docs preview --watch
```

Watch mode builds once, serves the output on loopback and rebuilds on source or configured asset changes. Refresh the browser after a successful rebuild. It is not a hot-reload server.

If an edit makes a link invalid or metadata malformed, the last good output remains available; the terminal shows the error. Correct the input and watch rebuilds. Restart preview when changing the configuration or its imported modules.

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

The build itself still writes `dist-docs/` directly; do not add another copy of the base folder inside it. Links and assets receive the prefix automatically.

For public search discovery you may set `siteUrl` to the full production URL ending in that base and enable `sitemap: true`. The generator will emit canonical links and a sitemap. Do not set a fictitious production URL just to create a sitemap.

## Publish with a static host

1. Run a clean build with the correct base and production URL (if known).
2. Review the generated site, including navigation and assets at the target base.
3. Upload the contents of `dist-docs/` to your static host. GitHub Pages can serve its output using the included `.nojekyll` file.
4. Configure the host's custom 404 behavior if you use legacy SPA compatibility or want the generated fallback page.
5. Confirm the published paths and assets. Submit the sitemap manually if you enabled it.

Lume Docs does not deploy the site, create credentials or configure a host. Do not serve a draft branch or watched build as a production release.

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

Use the same base for both commands. For an actual deployment, the checkout config accepts `LUME_DOCS_SITE_URL` as well; set it only to the chosen real URL. These environment variable names belong to this repository's config, not to every Lume Docs installation.
