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
| `npx lume-docs preview [port] [--watch]` | Serves the last build, or builds and watches for changes on loopback. |

## Inspect an existing directory

```sh
npx lume-docs inspect docs
npx lume-docs inspect docs --json
```

The default selected directory is `docs/`, independent of your config. Findings do not by themselves exit nonzero; unsafe paths or fatal filesystem errors do. Use `check` for build validity. See the [migration guide](../guide/migration.md).

## Preview and output ownership

```sh
npx lume-docs build
npx lume-docs preview 4180
```

The server uses loopback only and refuses to serve unowned output. Stop it with Ctrl-C. Watch mode builds first, then rebuilds on changes. It neither publishes a site nor replaces browser state automatically; refresh after each successful rebuild.

The output directory has an ownership marker. Build validates and stages the new site before replacing output previously created by Lume Docs. It refuses an unrelated pre-existing output directory. A project-level build lock prevents concurrent replacements. See [troubleshooting](../faq.md) for recovery.
