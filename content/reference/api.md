---
title: JavaScript API
description: Use the static generator directly from a Node.js build script.
---

Most projects can use the CLI. When you need to integrate site generation into an existing build script, use the package's ESM exports.

## defineConfig(config)

Returns the supplied config. Useful for a clear config-module contract, not a validator or TypeScript schema.

```js
import { defineConfig } from 'lume-docs';

export default defineConfig({
  title: 'My package',
  source: 'docs',
  base: '/'
});
```

## check(config, cwd)

Asynchronously validates configuration, source content, routes, links, references and generated options. It returns a result with `pages` and `assets` counts (and `unavailableLinks` if explicit pinned exceptions were used). It does not write generated output.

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

## defaultMessages

The frozen English dictionary lists every generated interface message. Read it to see the supported keys; supply only the strings you translate in `messages`. Variable labels use literal `{title}` or `{count}` placeholders. See the [language configuration](../reference.md#docs-in-another-language).

```js
import { defaultMessages } from 'lume-docs';
console.log(Object.keys(defaultMessages));
```
