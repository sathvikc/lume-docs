---
title: Writing pages
description: Author portable Markdown, add metadata, and link pages and assets.
---

## Markdown files

Each `.md` file becomes a page. Name the root homepage `index.md` or `README.md`; either name also works as a directory index. Do not put both in the same directory.

Use ASCII letters, digits, underscores, hyphens and periods in file names. A page named `guide/usage.md` normally builds at `/guide/usage/`. Routes can also be [set explicitly](navigation.md).

Ordinary Markdown and GitHub Flavored Markdown work: paragraphs, headings, lists, tables, task lists, fenced code, footnotes and local images. Code examples are displayed as text, never executed.

## Write useful titles and headings

A first Markdown H1 supplies the page title. Lume Docs renders the page title once and uses the remaining headings for its outline. A metadata title can override the default; an explicit navigation label can be different.

## Optional page metadata

Enable `frontmatter: true` in your config, then start a file with:

```yaml
---
title: Using the library
description: Learn the basic API.
---
```

The rest is Markdown. Only documented fields are interpreted; unknown top-level keys are ignored. Invalid YAML, explicit tags, aliases and draft pages are rejected. Keep drafts outside the published source.

A page with `layout: home` can add a hero, buttons and feature cards. The [landing-page recipe](../examples/index.md#landing-page) shows the same approach used here.

## Link to a page or section

```markdown
[Setup](install.md)
[Theme options](theme.md#color-and-layout-tokens)
[Overview](../index.md)
```

The renderer checks destinations and heading fragments, then rewrites links for your deployment base. Use normal Markdown heading slugs when authoring source; the default generated HTML prefix is `user-content-`. For imported public anchors, read [migration](migration.md).

Broken or unsafe links stop the build. External links are preserved, not fetched or validated for availability.

## Images and downloadable assets

Place local raster images (PNG, JPEG, GIF, WebP, AVIF, ICO) and supported PDF or text files inside the source tree. Use relative references and meaningful alternative text. Remote images and arbitrary raw HTML are not rendered.

For source code outside the Markdown tree, use [explicit inert downloads](../examples/index.md#source-downloads). Keep secret or private files outside all publishing inputs.

## A readable default

The default page includes a navigation list, section outline and previous/next links. Tables and code blocks can scroll and receive keyboard focus. The site is designed to read without JavaScript; optional search filtering and reviewed demos are separate.
