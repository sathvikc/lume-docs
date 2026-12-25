---
title: Writing pages
description: Author portable Markdown, add metadata, and link pages and assets.
---

## Markdown files

Each `.md` file becomes a page. Use `index.md` or `README.md` as a directory index, not both.

Use ASCII letters, digits, underscores, hyphens and periods in file names. A page named `guide/usage.md` normally builds at `/guide/usage/`. Routes can also be [set explicitly](navigation.md).

Markdown and GFM work: headings, lists, tables, task lists, fenced code, footnotes and local images. Code displays as text, never executes.

## Optional callouts

Set `callouts: true` in your site config to turn GitHub-style alert blockquotes into readable, labeled notes:

```markdown
> [!TIP]
> Keep the first example small.
```

> [!TIP]
> Keep the first example small.

Use `NOTE`, `TIP`, `IMPORTANT`, `WARNING` or `CAUTION` on its own marker line at the start of a top-level blockquote. Links, lists and fenced code inside remain normal checked Markdown. Unknown, nested, escaped and same-line markers stay literal. The default is off; custom CSS can style `.lume-callout` and its type class (for example `.lume-callout-tip`). Reading requires no script.

## Write useful titles and headings

The first H1 becomes the page title; later headings form the outline. Metadata can override the title and navigation can set its own label.

## Optional page metadata

Enable `frontmatter: true` in your config, then start a file with:

```yaml
---
title: Using the library
description: Learn the basic API.
---
```

Write Markdown below the closing delimiter. Unknown keys are ignored; invalid YAML, explicit tags, aliases and draft pages fail. Keep drafts outside published sources.

A page with `layout: home` can add a hero, buttons and feature cards. The [landing-page recipe](../examples/index.md#landing-page) shows the same approach used here.

## Link to a page or section

```markdown
[Setup](install.md)
[Theme options](theme.md#color-and-layout-tokens)
[Overview](../index.md)
```

Links and heading fragments are checked and rewritten for the deployment base. Use ordinary heading slugs; generated IDs are prefixed with `user-content-` by default. See [migration](migration.md) for old bookmarks.

Broken or unsafe links stop the build. External links are preserved, not fetched or validated for availability.

## Keep code examples in sync

Use the same file for your working example and the docs instead of maintaining two copies. List the public source file in trusted configuration:

```js
snippets: {
  hello: 'examples/hello.js',
  setup: { file: 'examples/full.js', region: 'setup' }
}
```

Reference its name in an empty code fence (use the language you want displayed):

~~~~markdown
```js snippet=hello
```
~~~~

A named region uses `// #region setup` and `// #endregion setup`, one marker per line. The builder copies the code between them without executing it. Watched preview updates when that source changes.

Only explicitly listed public files outside the docs and output can be used. The file is not downloadable unless you also configure a download. The rendered code is public; never list secrets or private files. See the [live sample](../examples/index.md#smallest-configuration) and [detailed rules on GitHub](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/docs/reference/authoring.md#linked-code-examples).

## Images and downloadable assets

Place local raster images (PNG, JPEG, GIF, WebP, AVIF, ICO) and supported PDF or text files inside the source tree. Use relative references and meaningful alternative text. Remote images and arbitrary raw HTML are not rendered.

For source code outside the Markdown tree, use [explicit inert downloads](../examples/index.md#source-downloads). Keep secret or private files outside all publishing inputs.

## A readable default

The default page has navigation, an outline, previous/next links and keyboard-focusable scrollable tables/code. Reading needs no JavaScript.

[Detailed reference on GitHub](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/docs/reference/authoring.md).
