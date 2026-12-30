---
title: Troubleshooting
description: Diagnose common installation, build, and preview failures.
---

## The package won't install from npm

Check that you have Node.js 20 or later and that `npm view lume-docs version` prints a version. To test a change that is not on npm yet, install a tarball from a checkout as described in [Quick start](guide/install.md#try-an-unreleased-checkout).

## The build says a URL is broken or unsafe

Check the reported source file and link. Use a relative Markdown path or an existing site route. A heading fragment must match the destination. Do not add the deployment base to link paths; the generator adds it.

For pinned historical imports, document an explicit audited unavailable link only if the original target genuinely does not exist. See [migration](guide/migration.md).

## A Markdown file is missing from navigation

If explicit navigation is enabled, list every Markdown page exactly once. Correct source-relative paths and remove duplicate entries. For automatic navigation, remove the explicit manifest.

## Preview still shows old content

Watch mode serves the last good build when validation fails. Read the terminal and correct the file; open pages reload after the next successful rebuild. If a configuration module changed, restart preview.

## The output directory is refused or a build is already running

The generator will not replace an unrelated directory. Choose a separate empty destination or the generator-owned output. Do not delete unrelated project files to force a build.

If an interrupted build leaves `.lume-build-lock/`, first confirm no build or watch process is running, then remove only that stale lock. If an error identifies a preserved previous-build recovery directory, inspect it before moving or deleting anything.

## Links work locally but not after deployment

Build with the real deployment base, serve the output directory at that base and do not add a second nested prefix. Use the same config for local subpath preview. See [preview and publish](guide/preview.md#set-the-deployment-base).

## Search did not find a word

Title mode searches titles and headings. Enable `search: 'body'` for visible prose tokens; terms must occur in the same block. Use `search: 'body-words'` and the content language for an optional word fallback, tested with Japanese. Fenced code and typo correction are not supported. The static link list still works with JavaScript off.

See the [search guide](guide/search.md) for scope and payload limits.
