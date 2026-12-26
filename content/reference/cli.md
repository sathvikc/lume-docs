---
title: CLI commands
description: Commands for initializing, validating, building, and previewing a site.
---

Run commands in the project directory containing your documentation configuration.

| Command | What it does |
| --- | --- |
| `npx lume-docs --version` | Prints the installed package version. |
| `npx lume-docs init` | Creates a minimal config and Markdown homepage. Refuses overwrite. |
| `npx lume-docs check` | Validates the site without writing output files. |
| `npx lume-docs build` | Builds and replaces generator-owned output. |
| `npx lume-docs inspect [source] [--json]` | Reports migration hints without running config or writing files. |
| `npx lume-docs preview [port] [--watch]` | Serves the last build, or builds, watches and refreshes open reading pages on loopback. |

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

Fix the first reported error and run check again. External URLs are not fetched. A failed build or watched rebuild leaves the last valid site intact.

## Preview and output ownership

```sh
npx lume-docs build
npx lume-docs preview 4180
```

The server uses loopback only and refuses to serve unowned output. Stop it with Ctrl-C. Watch mode builds first, then rebuilds on changes. It neither publishes a site nor replaces browser state automatically; refresh after each successful rebuild.

The output directory has an ownership marker. Build validates and stages the new site before replacing output previously created by Lume Docs. It refuses an unrelated pre-existing output directory. A project-level build lock prevents concurrent replacements. See [troubleshooting](../faq.md) for recovery.
