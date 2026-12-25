---
title: Worked examples
description: Small recipes you can copy into your own documentation project.
---

Try a working example first: [counter](counter.md) has a live increment/reset demo and the exact source. Use the recipes below to add a landing page or download to your own site.

## Smallest configuration

[Download the sample config](/_downloads/site/sample-config.mjs/source.txt). This code block uses the same checked-in file, not a copied example.

```js snippet=starter
```

It uses ordinary Markdown in `docs/` and enables title-and-heading search. Save it as `lume.config.mjs`, create your own `docs/index.md`, then run the [quick start](../guide/install.md).

## Landing page

Set `frontmatter: true` in your configuration and use a Markdown page with simple structured metadata:

```yaml
---
layout: home
title: My package
description: A small library for useful things.
hero:
  tagline: From first install to your first working example.
  actions:
    - text: Get started
      link: guide/setup.md
features:
  - title: Quick setup
    details: Start small and add options later.
    link: guide/setup.md
---
```

Create `guide/setup.md` in the same source tree. Add ordinary Markdown below the closing delimiter. Lume Docs renders the landing page with the built-in layout and the accessible documentation list, not a custom runtime app. The homepage here uses that interface.

## Source downloads

Keep downloadable files outside the Markdown source and output, then explicitly list files to publish:

```js
export default {
  downloads: ['examples/hello.js']
};
```

Then add this Markdown link to a page:

```markdown
[Download the example](/_downloads/examples/hello.js/source.txt)
```

Files must be plain UTF-8 text up to 2 MiB. The resulting URL serves inert text under `source.txt`, with the original filename available for download. Use your own trusted public source files and configure a static host to serve text as text.

## Runnable example

The [counter](counter.md) demonstrates a reviewed, local opt-in demo on an ordinary documentation page. The same page has a source download and is useful with JavaScript disabled.

Lume Docs does not install or bundle arbitrary examples, nor run code from Markdown by default.

[Detailed reference on GitHub](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/docs/reference/examples.md).
