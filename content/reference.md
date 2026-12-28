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
| `inlineSemantics` | false | Preserve bare matched kbd, sub and sup inline tags. |
| `lang` | `'en'` | Language of the documentation content, such as `'fr-CA'`. |
| `dir` | unset | Explicit content direction: `'ltr'` or `'rtl'`. |
| `messages` | English | Optional interface labels, with English fallback. |
| `search` | false | `true` for title/heading, `'body'` for prose, `'body-words'` for optional word fallback. |
| `headingIds` | `'safe'` | Sanitizer-prefixed IDs; `'github'` preserves imported heading bookmarks. |
| `headingAliases` | unset | Source-file mapping of old slugs to existing heading slugs. |
| `navigation` | automatic | Ordered pages, generated directory groups and route overrides. |
| `theme` | built-in | Branding, CSS, navigation links and page regions. |
| `redirects` | empty | Checked local aliases to existing routes and sections. |
| `legacySpa` | false | Opt-in resolver for a previous client-side routing scheme. |
| `downloads` | empty | Explicit public UTF-8 source downloads. |
| `snippets` | unset | Named, public source code blocks. |
| `githubSource` | unset | Exact imported GitHub source and known local link mapping. |
| `unavailableLinks` | empty | Explicit pinned exceptions for audited missing historical links. |
| `collections` | unset | Separate versioned or ordinary site-wide content trees. |
| `translations` | unset | Explicit groups of equivalent translated page routes. |
| `versionTopics` | unset | [Connect renamed topics across versions](guide/versions.md#keep-a-renamed-topic-connected). |

Paths must be relative to the project. Sources and output must be separate and symlinks are rejected. A configured entry must resolve to a real page. Read [navigation and routes](guide/navigation.md) for detailed rules.

## Collections

Use `collections` instead of one `source` when you have at least two independent documentation snapshots or distinct site sections. They have their own label, source, entry, navigation, pinned source and optional unavailability exceptions. Source downloads, code snippet allowlists and heading aliases belong to individual collections. Collections can inherit or override search, metadata, callouts, inline semantics, language, direction, messages, heading mode and theme. Site-wide URL base, output, sitemap and redirects still apply. Omit inherited options to use the site setting. Explicit undefined is generally treated as omission, but a collection theme property with undefined can override a site theme property. Inside a collection, `frontmatter: null`, `search: null` and `headingIds: null` also inherit the corresponding site setting. Use the documented values at site level.

For details and a working configuration see [documentation versions](guide/versions.md).

## Docs in another language

Use `lang` for your content's language. Set `dir: 'rtl'` for a right-to-left language such as Arabic; leave it unset for ordinary left-to-right content.

```js
export default {
  title: 'وثائق المشروع',
  source: 'docs',
  lang: 'ar',
  dir: 'rtl',
  messages: { search: 'بحث', searchClear: 'مسح' },
  search: true
};
```

Set `messages` only for the labels you want to translate. Omitted labels stay English and retain English language/direction metadata. Translate Markdown footnote labels with `footnotes` and `footnoteBack` (include `{count}` once in the return-link name, such as `العودة إلى المرجع {count}`). You can load a plain JSON dictionary from your config instead of writing the strings inline:

```js
import { readFile } from 'node:fs/promises';

const ar = JSON.parse(await readFile(new URL('./locales/ar.json', import.meta.url), 'utf8'));
export default { title: 'وثائق المشروع', source: 'docs', lang: 'ar', dir: 'rtl', messages: ar };
```

```json
{
  "skip": "انتقل إلى المحتوى",
  "search": "بحث",
  "searchCount": "{count} نتائج",
  "searchClear": "مسح"
}
```

An ordinary JS module exporting the same object works too. Import `defaultMessages` from `lume-docs` to inspect every supported key. Keep only translated keys in your own dictionary and restart watched preview when you edit it.

For several languages, use independent collections (`versioned: false`) with explicit entries and their own `lang`, `dir` and `messages`. Link to those entries with `theme.links`, using language names in their native script:

```js
theme: {
  links: [
    { text: '日本語', href: '/ja/', lang: 'ja', dir: 'ltr' },
    { text: 'العربية', href: '/ar/', lang: 'ar', dir: 'rtl' }
  ]
}
```

These static links are useful for language homepages. To let readers keep their place when switching languages, list equivalent pages using their generated routes:

```js
translations: [
  ['/en/', '/ar/'],
  ['/en/getting-started/', '/ar/start/']
]
```

Lume Docs adds language choices to the header of each listed page, using the collections' labels, language and direction. Two or three choices appear directly; four or more use a compact expandable list showing the current language. Set `messages.languages` to translate the control's name. Leave out untranslated pages so readers never land on the wrong topic.

When you combine translations and historical versions, each group should contain the same topic in the same release. With this option enabled, the version chooser stays in the current language; without it, existing version navigation is unchanged. All paths must be exact generated page routes, with a trailing slash. A group cannot repeat a route or language. Search pages and redirects are not allowed. If you also set `siteUrl` to your production URL, Lume Docs adds reciprocal absolute `hreflang` links in the head of explicitly mapped, indexable translations. Pages marked `noindex` and extended locale forms are left out of these discovery links; the visible language choices still work. No sitemap setting is needed and no search ranking is promised.

There is no automatic translation, language detection or remote service. Provide translated content and test layout and assistive technology before publishing.

## Accessibility is built in

No accessibility switch is needed. The default site uses semantic HTML, a skip link, native keyboard controls, visible focus indicators, page language and a labeled search field with status updates. Tests guard default light/dark color contrast and the static markup. Custom themes and authored content still need real keyboard, zoom, reflow and screen-reader testing; the generator does not certify WCAG compliance.

## Customize without changing the content

The optional [theme settings](guide/theme.md) control branding, header and page links, CSS, footer, outline and pager. A [landing page](examples/index.md#landing-page) uses Markdown metadata rather than a custom HTML renderer.

The generator also exports [JavaScript build functions, a config helper and the default message keys](reference/api.md). The config options here are shared with the CLI.
