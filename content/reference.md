---
title: Configuration reference
description: Understand the supported site and collection options.
---

Lume Docs loads the default export from the trusted `lume.config.mjs` in the project root. The file is executable JavaScript: use only code you trust.

Most sites need just a title and source directory:

```js
export default {
  title: 'My package',
  source: 'docs',
  base: '/',
  outDir: 'dist-docs'
};
```

[Download this config](/_downloads/site/sample-config.mjs/source.txt). It also enables the small default title search.

## Site options

| Option | Default | Purpose |
| --- | --- | --- |
| `title` | Documentation | Site name and browser titles. |
| `source` | `'docs'` | Relative Markdown source directory. |
| `outDir` | `'dist-docs'` | Generator-owned direct child of the project. |
| `base` | `'/'` | Public directory-style URL prefix. |
| `entry` | `'/'` | Local route opened by site branding and preview. |
| `siteUrl` | unset | Actual absolute production URL ending at the base. |
| `sitemap` | false | Emit sitemap when `siteUrl` is supplied. |
| `frontmatter` | false | Enable supported YAML metadata on pages. |
| `callouts` | false | Enable five GitHub-style alert markers. |
| `lang` | `'en'` | Language of the documentation content, such as `'fr-CA'`. |
| `dir` | unset | Explicit content direction: `'ltr'` or `'rtl'`. |
| `search` | false | `true` for title/heading, `'body'` for prose, `'body-words'` for optional word fallback. |
| `headingIds` | `'safe'` | Sanitizer-prefixed IDs; `'github'` preserves imported heading bookmarks. |
| `navigation` | automatic | Explicit ordered pages, groups and route overrides. |
| `theme` | built-in | Branding, CSS, navigation links and page regions. |
| `redirects` | empty | Checked local aliases to existing routes and sections. |
| `legacySpa` | false | Opt-in resolver for a previous client-side routing scheme. |
| `downloads` | empty | Explicit public UTF-8 source downloads. |
| `githubSource` | unset | Exact imported GitHub source and known local link mapping. |
| `unavailableLinks` | empty | Explicit pinned exceptions for audited missing historical links. |
| `collections` | unset | Separate versioned or ordinary site-wide content trees. |

Paths must be relative to the project. Sources and output must be separate and symlinks are rejected. A configured entry must resolve to a real page. Read [navigation and routes](guide/navigation.md) for detailed rules.

## Collections

Use `collections` instead of one `source` when you have at least two independent documentation snapshots or distinct site sections. They have their own label, source, entry, navigation, pinned source and optional unavailability exceptions. Collections can inherit or override search, metadata, callouts, language, direction, heading mode and theme. Site-wide URL base, output, sitemap and redirects still apply.

For details and a working configuration see [documentation versions](guide/versions.md).

## Docs in another language

Use `lang` for your content's language. Set `dir: 'rtl'` for a right-to-left language such as Arabic; leave it unset for ordinary left-to-right content.

```js
export default {
  title: 'وثائق المشروع',
  source: 'docs',
  lang: 'ar',
  dir: 'rtl',
  search: true
};
```

Both options can be overridden independently per collection. If a site sets `dir: 'rtl'`, explicitly set `dir: 'ltr'` on a left-to-right collection. Use `versioned: false` for independent language sections, and link to their entries with your own theme links. The generated article declares its language and direction, and fenced code blocks retain left-to-right direction on RTL pages. Search results retain their collection's language and direction. Generated English labels keep English language and left-to-right direction on non-English or RTL pages; the interface is not translated.

This does not translate content, create locale routes automatically, mirror every detail of the layout or provide language-specific search stemming. Supply your own translated page titles and navigation labels. Check your theme visually with readers of the target language before publishing.

## Customize without changing the content

The optional [theme settings](guide/theme.md) control branding, header and page links, CSS, footer, outline and pager. A [landing page](examples/index.md#landing-page) uses Markdown metadata rather than a custom HTML renderer.

The generator also exports [two JavaScript build functions and a config helper](reference/api.md). The config options here are shared with the CLI.
