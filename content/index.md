---
layout: home
title: Documentation from Markdown
description: Lume Docs turns a folder of Markdown into a static documentation site you can host anywhere.
hero:
  tagline: Write the docs. Build ordinary HTML. Host it wherever you want. Lume Docs gives you navigation, themes, and local search without a frontend framework.
  actions:
    - text: Get started
      link: guide/install.md
    - text: See examples
      link: examples/index.md
    - text: Source on GitHub
      link: https://github.com/sathvikc/lume-docs
features:
  - title: Markdown first
    details: Write ordinary Markdown and GFM with optional page metadata. Keep your content portable.
    link: guide/writing.md
  - title: Build once, host anywhere
    details: Serve HTML, CSS and local assets at a root URL or a project subpath. Reading needs no JavaScript.
    link: guide/preview.md
  - title: Keep versions separate
    details: Build independent documentation snapshots with a version picker and validated local links.
    link: guide/versions.md
  - title: A useful default theme
    details: Start with a complete reading layout, then change branding, colors and page links as needed.
    link: guide/theme.md
  - title: Find the right page
    details: Optional local title search or body-text filtering, with no external search service.
    link: guide/search.md
  - title: Migrate deliberately
    details: Inspect an existing source tree and find links that need attention before publishing.
    link: guide/migration.md
---

## A documentation site in three commands

Once Lume Docs is installed in a project:

```sh
npx lume-docs init
npx lume-docs build
npx lume-docs preview
```

Open the local URL printed by the last command. Use the [installation guide](guide/install.md) to create a project with the current packed version: Lume Docs 0.21.0 is not published to a package registry yet.

## Who is it for?

Independent library maintainers, open-source teams and anyone who wants a clear technical guide without running a documentation server. The generator is a Node.js build tool; the generated site is a collection of static files. This very website is built using Lume Docs from its own Markdown source.

You control the source, theme and hosting. There is no mandatory account, database or browser runtime. Advanced options stay optional; ordinary Markdown is the starting point.

[Browse the configuration](reference.md) · [Read what is supported](reference/security.md) · [Release notes](release-notes.md)
