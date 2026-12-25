---
title: Safety and limitations
description: Separate the generator's public content model from trusted code and deployment.
---

## Markdown is content

Ordinary Markdown and supported metadata are parsed and sanitized before rendering. Arbitrary raw HTML, unsafe links, remote images and unknown asset suffixes are not rendered as executable content. Fenced code is text. Unsupported source formats such as MDX are rejected instead of executed.

This is not a universal HTML or file converter. Restrictive handling may require manually adapting existing docs.

## Config is trusted code

The JavaScript config runs with the build process's privileges. Theme CSS and page link callbacks are trusted author code. Do not load untrusted configs. The read-only `inspect` command does not load config or executable inputs.

Explicit `trustedDemo` configurations can run reviewed local code in a constrained iframe. This is not a security boundary for hostile content; see the [counter example](../examples/counter.md#boundaries).

## Publishing is public

Search, generated HTML, assets, and source downloads can expose the data you publish. `noindex` and sitemap exclusions are not access controls. Keep drafts, secrets and private inputs outside all selected source, download and snippet paths. A code snippet can display only a named public file selected by trusted configuration; it is text, not an executable include.

`draft: true` is rejected when frontmatter is enabled. There is no private-draft publication workflow, accounts, authentication or CMS in the generator.

## Filesystem safeguards

Build sources/assets are checked for valid paths, symlinks, output overlap, ownership and destination collisions. Builds are exclusive per project and use a staged output. These checks are designed for ordinary project edits, not a hostile concurrent local process.

The local preview uses loopback; it is not a production hosting server.

## What is not supported?

- A mandatory frontend framework, arbitrary user plugins or custom renderer replacement.
- MDX component execution, arbitrary HTML, a WordPress-style admin or hosted search service.
- Typo-correcting, semantic or exhaustive code search.
- Hosted deployment/authentication/database management.
- A claim of complete browser or assistive-technology support without testing your actual theme and site.

Use the [migration inventory](../guide/migration.md) to identify practical differences before changing an existing site.


Optional code-copy controls use the standard Clipboard write method only after a direct user click or keyboard activation. They copy the visible code block's exact rendered text, never read clipboard contents, make network requests, run that text, or use a hidden textarea or insecure fallback. Browser policy may reject the request; the button reports failure instead of claiming it copied. Trusted demo pages do not load the copy script.
