---
title: Navigation and routes
description: Group pages, choose stable routes, and keep links working.
---

## Automatic navigation

By default, the generator orders pages by their routes, with the root page first. Markdown headings form a section outline. The previous and next links use that same reading order.

For larger docs, use an explicit navigation list:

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

Every Markdown file must appear once. A route or display title is optional. Groups can be nested up to eight levels; the current page's groups open automatically, and readers can open others without JavaScript. `open: true` makes a group open initially on other pages too.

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
