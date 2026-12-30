---
title: CLI commands
description: Commands for initializing, validating, building, previewing, and locally serving a site.
---

Run commands in the project directory containing your documentation configuration. Commands reject extra operands and unknown options instead of guessing; `init`, `build` and `check` do not take a directory argument. Use `check --all-links` for grouped link diagnostics. Preview and serve accept decimal port numbers (0 is available only for serve).

| Command | What it does |
| --- | --- |
| `npx lume-docs --version` | Prints the installed package version. |
| `npx lume-docs --help` | Prints the command summary. |
| `npx lume-docs init` | Creates a minimal config and Markdown homepage. Refuses overwrite. |
| `npx lume-docs check` | Validates the site without writing output files. |
| `npx lume-docs check --all-links` | Report up to 100 link and image problems in one check. |
| `npx lume-docs build` | Builds and replaces generator-owned output. |
| `npx lume-docs inspect [source] [--json]` | Reports migration hints without running config or writing files. |
| `npx lume-docs preview [port] [--watch]` | Serves the last build, or builds, watches and refreshes open reading pages on loopback. |
| `npx lume-docs serve [port]` | Validates one snapshot and renders reading pages on request over loopback. No static output is written. |

## Inspect an existing directory

```sh
npx lume-docs inspect docs
npx lume-docs inspect docs --json
```

The default selected directory is `docs/`, independent of your config. Findings do not by themselves exit nonzero; unsafe paths or fatal filesystem errors do. Use `check` for build validity. See the [migration guide](../guide/migration.md).

## Fix broken links

Run `npx lume-docs check` before publishing. For a link or image that fails validation, the message identifies its source file, usage line and column when available, and why it failed:

```text
Broken or unsafe URL in guide/setup.md:24:8: usage.md#old (heading fragment not found in target page)
```

Versioned sites include the collection label. Reference-style links point to the usage, not their definition. Generated landing-page links identify the frontmatter field instead of guessing a line. Query values and destinations resembling user info are omitted from errors.

By default, check stops at the first error. For a migration with multiple broken links, run `npx lume-docs check --all-links` to report up to 100 independent link and image problems, then fix them together. Invalid configuration, unsafe source paths or failed parsing still stop the check first; other validation does not continue past collected errors. External URLs are not fetched. A failed build or watched rebuild leaves the last valid site intact.

## Preview and output ownership

```sh
npx lume-docs build
npx lume-docs preview 4180
```

The server uses loopback only and refuses to serve unowned output. Stop it with Ctrl-C. Watch mode builds first, then rebuilds on changes. Open reading pages reload by themselves after each successful rebuild. Watch mode never publishes a site.

The output directory has an ownership marker. Build validates and stages the new site before replacing output previously created by Lume Docs. It refuses an unrelated pre-existing output directory. A project-level build lock prevents concurrent replacements. See [troubleshooting](../faq.md) for recovery.


## Request-time serving

```sh
npx lume-docs serve 4180
```

No prior build is needed. The server reads source and assets only while preparing the project. It uses the configured base and entry; the printed URL points to the entry. The default port is 4173, and 0 selects a free local port. Stop with Ctrl-C. Restart after source or configuration changes; there is no watch option here.

It serves known public routes and generated assets only. Valid missing routes return HTTP 404; malformed paths are rejected. Only GET and HEAD are supported. Responses are not cached by this adapter. It is local-only and does not provide public hosting, authentication, compression, live sources or revalidation. See [preview and publish](../guide/preview.md#serve-pages-on-request-optional).
