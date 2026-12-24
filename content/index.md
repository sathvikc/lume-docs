---
layout: home
title: Documentation from Markdown
description: Turn your Markdown into a static documentation site, with navigation and search.
hero:
  tagline: Write Markdown. Build a site. Host it anywhere.
  actions:
    - text: Get started
      link: guide/install.md
    - text: See examples
      link: examples/index.md
    - text: Source on GitHub
      link: https://github.com/sathvikc/lume-docs
features:
  - title: Markdown first
    details: Write ordinary Markdown with optional metadata.
    link: guide/writing.md
  - title: Static output
    details: Navigation and reading work without JavaScript.
    link: guide/preview.md
  - title: Make it yours
    details: Add a theme, local search or versioned docs as needed.
    link: reference.md
---

## A documentation site in three commands

Once Lume Docs is installed in a new project:

```sh
npx lume-docs init
npx lume-docs build
npx lume-docs preview
```

`init` creates `docs/index.md` and a config. The build creates `dist-docs/index.html`; preview prints a local URL. Open it and start editing Markdown.

This development package is not published yet. [Quick start](guide/install.md) shows how to install it from this checkout.

## Who is it for?

Use Lume Docs for package manuals, open-source projects and versioned documentation. The generated site works on a static host. This very site is built with Lume Docs.

Use a different tool if you need MDX components, an admin portal or a hosted search service. [Supported features and limitations](reference/security.md) explains what works today.

[Configuration](reference.md) · [Examples](examples/index.md) · [Release notes](release-notes.md)
