---
title: Migrate existing documentation
description: Inspect sources, adapt unsupported formats and preserve links.
---

Migrate one small section first. Keep the original files, record the URLs readers already use, and compare the new output before moving more pages.

## Inventory the source first

From the project root:

```sh
npx lume-docs inspect docs
npx lume-docs inspect docs --json
```

Use the actual source path, relative to the project. The report flags unsupported files, metadata, HTML, directives and links. It never executes config or fetches URLs.

Adapt the files and config, then run `check`. For many broken links, run `npx lume-docs check --all-links` to repair them together. A clean inventory alone does not prove compatibility.

## Start from a package README

Keep the package's own README, source files and build scripts unchanged. Create a separate docs project using [Quick start](install.md), then copy only the public Markdown and assets you want to publish into its source folder, keeping their relative layout. If you use the copied README as the homepage, remove only the generated welcome placeholder. Add the changelog separately if needed.

Run the inventory before adapting markup. A raw HTML logo can become a normal Markdown image; a relative `LICENSE` link can point to an explicitly pinned source file using the GitHub mapping below. Do not point the docs source at the whole package repository. Review the output before publishing.

## Supported formats

| Source | Status |
| --- | --- |
| Plain Markdown (`.md` and `.markdown`) and GFM | Supported. |
| Restricted frontmatter | Opt-in title, description and landing metadata; other dialect-specific keys are not interpreted. |
| Raster and PDF/text assets | Supported suffixes; paths and destinations are checked. |
| MDX, reStructuredText, AsciiDoc, notebooks | Not parsed. Convert the relevant source deliberately. |
| Framework-specific plugins and components | Not interpreted. Replace with portable Markdown or use a separately reviewed integration. |

Raw HTML is disabled except a plain-text `details`/`summary` disclosure with Markdown children and opt-in bare `kbd`, `sub` and `sup` inline pairs (see [writing pages](writing.md#optional-keyboard-keys-and-subscripts)). Do not expect another generator's HTML, styles or scripts to work unchanged.

## Convert other source formats

Keep the original files separate and convert reviewed pages to ordinary Markdown. Map headings and links, then check the result. Do not execute a foreign generator configuration or silently drop unsupported syntax. When publishing converted third-party text, retain applicable licenses, NOTICE and required attribution, and identify your modifications.

The [real reStructuredText migration study](https://github.com/sathvikc/lume-docs/blob/main/docs/design/ADOPTERS.md#0220-a-real-restructuredtext-migration-without-executing-sphinx) demonstrates four Requests documentation pages and an include-dependent page that is deliberately refused. The [AsciiDoc migration study](https://github.com/sathvikc/lume-docs/tree/main/benchmark/asciidoc-migration) uses Asciidoctor and Pandoc on three real Apache Camel pages. It shows how to keep code languages, notes, tables, old heading IDs and images while replacing interactive tabs with labeled code examples. Include-dependent pages need separate review.

These are optional author-side conversions, not native format support. Convert only trusted sources; do not publish intermediate HTML or assume a tool’s secure mode removes unsafe markup.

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

Use the real full commit SHA. Included links stay local. Omitted files can link to the pinned source or a checked local route via `localRoutes`, not both.

For audited historical missing links, use `unavailableLinks` with a pinned source. A visible unavailable note replaces the broken link; unused exceptions fail.

## Migrate filenames with non-ASCII characters

Source filenames and route segments must use the supported ASCII path grammar. Page titles, Markdown text and heading IDs can still use Chinese, Japanese, Arabic or accented characters.

Keep a separate original-to-ASCII filename map, copy the files to your new source directory and rewrite their local links. Do not blindly transliterate names: different originals can map to the same destination. If old URLs contained Unicode or encoded spaces, configure and test exact redirects separately on your own host. The built-in redirects and HTTP export recipe do not cover those paths.

See the [tested migration workflow](https://github.com/sathvikc/lume-docs/tree/main/benchmark/unicode-path-migration).

## Preserve public URLs

Use [navigation and redirects](navigation.md) to keep URLs. Choose `headingIds: 'github'` only to preserve old bookmarks. Keep the default safe mode if adding your own browser scripts. `headingOverrides`, set on a navigation page entry together with `headingIds: 'github'`, replaces a generated heading ID with an old one when splitting a document. Use [heading aliases](navigation.md#keep-old-heading-bookmarks) to keep both the old and the new heading bookmark. Keys and targets are checked.

For a previously hash-routed site, opt into `legacySpa` and set up the host's custom 404 file. Unknown routes stay on the fallback. Ordinary Markdown and no-JavaScript browsing remain available.

## Check the result, not only the source

Build at the intended base. Compare navigation, assets, code blocks and bookmarks against the original. Document anything lost.

The repository includes [Lume-SSR and Lume.js adoption examples](https://github.com/sathvikc/lume-docs/tree/main/examples). Selected Starlight/VitePress/MkDocs imports and MDX rejection are documented in the repository's design research; they do not imply drop-in replacement for those frameworks.

[Detailed reference on GitHub](https://github.com/sathvikc/lume-docs/blob/main/docs/reference/migration.md).
