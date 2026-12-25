---
title: Navigation and routes
description: Group pages, choose stable routes, and keep links working.
---

## Automatic navigation

By default, the generator orders pages by their routes, with the root page first. Markdown headings form a section outline. The previous and next links use that same reading order.

For larger docs, group pages yourself or generate a group from a folder. An explicit navigation list gives you exact page order and routes:

```js
navigation: [
  {
    title: 'Get started',
    open: true,
    pages: [
      { file: 'index.md' },
      { file: 'guide/install.md', title: 'Install' },
      { file: 'guide/usage.md', route: '/usage/' }
    ]
  },
  {
    title: 'Reference',
    pages: [
      {
        title: 'API',
        pages: [{ file: 'reference/api.md' }]
      }
    ]
  }
]
```

Every Markdown file must belong to one group. A route or display title is optional. Groups can be nested up to eight levels; the current page's groups open automatically, and readers can open others without JavaScript. `open: true` makes a group open initially on other pages too.

## Generate navigation from folders

If your guides or API reference grow often, let the directory generate its pages:

```js
navigation: [
  { title: 'Start', pages: [{ file: 'index.md' }] },
  { title: 'Guides', directory: 'guide', open: true },
  { title: 'Reference', directory: 'reference' }
]
```

Adding a Markdown file to either folder adds it to the next build's navigation and previous/next links. Nested folders become groups. The index or README comes first, then the other files, then folders, in filename order. Page labels use their rendered titles; nested group labels use folder names.

Use `directory: '.'` to include all documentation in one group. Do not list the same page twice or overlap directories. Use explicit `pages` for special labels, custom routes, demos or a curated order. Only Markdown pages generate entries; assets do not.

## Route rules

- Routes are site-relative, directory-style paths starting and ending with `/`.
- Every file needs a distinct route; collisions fail.
- Keep all routes under their collection's entry if you use collections.
- Keep `base` out of configured page routes. The build adds it to generated links.

Source links may use Markdown filenames (recommended) or explicit local routes. Link to headings with the source slug. Generated output uses safe-prefixed IDs by default; `headingIds: 'github'` is an explicit compatibility choice for older bookmarks.

## Redirects and old bookmarks

Example of a local alias:

```js
redirects: {
  '/old-usage/': '/usage/'
}
```

Targets can include a valid local heading fragment if needed. Redirects cannot override a real page or point offsite. A generated redirect gives readers a script-free destination link.

To migrate an old hash-routed site, `legacySpa: true` resolves known old routes using the root and the generated 404 page. It cannot resolve an unknown hash with JavaScript off; the entry link still works. Serve the generated custom 404 for missing paths on the host. See [migration](migration.md) for more details.

[Detailed reference on GitHub](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/docs/reference/navigation.md).
