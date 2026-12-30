---
title: JavaScript API
description: Use the generator from Node.js to build or serve documentation.
---

Most projects can use the CLI. When you need to integrate site generation into an existing build script, use the package's ESM exports.

## defineConfig(config)

Returns the supplied config unchanged. In a TypeScript-aware editor, it completes the supported options and checks their types. Runtime validation happens in check, build or serve.

```js
import { defineConfig } from 'lume-docs';

export default defineConfig({
  title: 'My package',
  source: 'docs',
  base: '/'
});
```

### Editor checks without changing your build

In `lume.config.mjs`, you can use the existing helper above, or annotate a plain object without a runtime import:

```js
// @ts-check
/** @type {import('lume-docs').Config} */
const config = { title: 'My package', search: 'body' };
export default config;
```

In a TypeScript application calling the JavaScript API, use `import type { Config } from 'lume-docs'` and `satisfies Config` to retain your object's inferred type. The CLI still loads `lume.config.mjs`, not a TypeScript file. No TypeScript dependency or compile step is required for ordinary docs.

Optional configuration fields accept explicit undefined where the runtime accepts it, even with TypeScript exact optional-property checking. Prefer omitting inherited theme fields: an explicit undefined on a collection theme property can reset that site-level value to its default. Required fields, supplied dictionary entries and mapping values still need valid values. These declarations catch literal misspellings and incorrect option shapes; they do not validate paths, routes, message placeholders or cross-option relationships such as sitemap requiring siteUrl. JavaScript objects and variables may contain additional properties under TypeScript's structural typing rules. Run `lume-docs check` before publishing.

## check(config, cwd)

Asynchronously validates configuration, source content, routes, links, references and generated options. It returns a result with `pages` and `assets` counts (and `unavailableLinks` if explicit pinned exceptions were used). It does not write generated output.

For multiple broken links, use `await check(config, root, { allLinks: true })`. It rejects with an `AggregateError` containing the collected link/image errors (up to 100). Other prerequisite failures still reject immediately; the normal success result is unchanged.

## build(config, cwd)

Asynchronously validates and generates the site, returning `pages`, `assets` and the resolved `outDir` (plus used unavailable link exceptions, if any).

```js
import { build, check } from 'lume-docs';

const config = {
  title: 'My package',
  source: 'docs',
  outDir: 'dist-docs',
  base: '/'
};

const root = process.cwd();
await check(config, root);
const { pages, outDir } = await build(config, root);
console.log('Built', pages, 'pages in', outDir);
```

The functions default to an empty config and the current working directory. Pass a project directory explicitly if the build script is located elsewhere. They reject on invalid inputs or failed filesystem operations, so let failures stop CI rather than hiding them.

The exported async `normalizeConfig(config, cwd)` resolves and validates paths and configuration for integrations; its normalized internal shape is not a plugin or content adapter contract. Use `build` or `check` with the public config options for normal applications.

## serve(config, cwd, options)

Starts the optional local request-time server after validating the project and loading one source snapshot.

```js
import { serve } from 'lume-docs';

const site = await serve({ title: 'My package' }, process.cwd(), { port: 4180 });
console.log(site.url);
// When done:
await site.close();
```

The result includes the local entry URL, page and asset counts, any used unavailable-link exceptions, and an idempotent async `close()` method. The optional port defaults to 4173; 0 chooses a free port. Explicit close ends remaining connections and releases the retained generation.

For repeated requests to known pages, optionally render just those pages once at startup:

```js
import { serve } from 'lume-docs';
import config from './lume.config.mjs';

const site = await serve(config, process.cwd(), {
    port: 4180,
    prerender: ['/docs/', '/docs/2.7/']
});
```

List exact reading routes without the deployment base, using their generated trailing slash. Unknown routes, duplicates, aliases and wildcards are rejected before listening. Omit the list for ordinary request-time rendering. Selected HTML bytes stay in memory until close; unselected pages still render on request. This is startup prerendering, not prebuilt static files or revalidation.

No output directory is created, read for serving, or replaced. Ordinary unselected page layout runs on demand; source parsing, link checks, theme callbacks, assets and search preparation occur before listening. Restart to see source changes. This is loopback only, not a production server integration or private-content service.

## defaultMessages

The frozen English dictionary lists every generated interface message. Read it to see the supported keys; supply only the strings you translate in `messages`. Variable labels use literal `{title}` or `{count}` placeholders. See the [language configuration](../reference.md#docs-in-another-language).

```js
import { defaultMessages } from 'lume-docs';
console.log(Object.keys(defaultMessages));
```
