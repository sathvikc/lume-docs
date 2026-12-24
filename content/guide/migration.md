---
title: Migrate existing documentation
description: Inspect sources, adapt unsupported formats and preserve links.
---

## Inventory the source first

From the project root:

```sh
npx lume-docs inspect docs
npx lume-docs inspect docs --json
```

Choose the actual source path, relative to your project. The command reports Markdown candidates, supported asset suffixes, unsupported files and possible metadata/HTML/directive/link issues. It does not execute a config module, parse unsupported formats or fetch links.

The result is a review aid, not a complete compatibility check. Use `check` after adapting files and writing your configuration.

## Supported formats

| Source | Status |
| --- | --- |
| Plain Markdown (`.md`) and GFM | Supported. |
| Restricted frontmatter | Opt-in title, description and landing metadata; other dialect-specific keys are not interpreted. |
| Raster and PDF/text assets | Supported suffixes; paths and destinations are checked. |
| MDX, reStructuredText, AsciiDoc, notebooks | Not parsed. Convert the relevant source deliberately. |
| Framework-specific plugins and components | Not interpreted. Replace with portable Markdown or use a separately reviewed integration. |

Arbitrary raw Markdown HTML is disabled. The exact paired native details/summary pattern with plain-text summary and Markdown children is supported. Do not assume HTML, styles or scripts from another generator will preserve their behavior.

## Import from a pinned GitHub source

Keep included source files in the same repository-relative layout within your chosen source directory. Set an exact commit and explicit references:

```js
githubSource: {
  repository: 'owner/project',
  commit: '0123456789012345678901234567890123456789',
  refs: ['main'],
  externalFiles: ['LICENSE', 'examples/demo.js']
}
```

Replace the example commit with the real full commit SHA. Local included links remain local; explicitly omitted files can link out to their pinned source. A `localRoutes` mapping can link an omitted source file to a real generated local page instead. Do not list the same file in both options. Local target routes and fragments must exist.

For audited broken historical links, use an explicit `unavailableLinks` entry in that pinned configuration. The build displays a note instead of a dead link. An unused exception is an error. This is not a general ignore-broken-links setting.

## Preserve public URLs

Use [explicit navigation routes and checked redirects](navigation.md). Use `headingIds: 'github'` only when retaining old heading bookmarks on pages without custom scripts. In safe mode, sanitized heading IDs are prefixed. GitHub heading mode supports explicit `headingOverrides` for genuine split-page migrations, with checked original and resulting ID uniqueness.

For a previously hash-routed site, opt into `legacySpa` and set up the host's custom 404 file. Unknown routes stay on the fallback. Ordinary Markdown and no-JavaScript browsing remain available.

## Check the result, not only the source

Build at the intended base, verify navigation and assets, and compare original code blocks and public bookmarks. Do not silently discard features you cannot reproduce.

The repository includes [Lume-SSR and Lume.js adoption examples](https://github.com/sathvikc/lume-docs/tree/evolution/lume-docs/examples). Selected Starlight/VitePress/MkDocs imports and MDX rejection are documented in the repository's design research; they do not imply drop-in replacement for those frameworks.
