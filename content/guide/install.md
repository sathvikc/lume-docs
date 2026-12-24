---
title: Quick start
description: Install the current development package and build your first documentation site.
---

## Requirements

- Node.js 20 or later, with npm.
- A project with a writable folder for Markdown and a separate build output.
- No frontend framework or web server is required to build.

Lume Docs 0.21.0 is currently an unpublished development package. Use a tarball from the checkout instead of depending on an unverified registry release.

## Install from the checkout

In the Lume Docs checkout:

```sh
npm ci
tarball="$PWD/$(npm pack --silent)"
```

Set up your documentation project (adjust the directory as needed):

```sh
mkdir -p ~/my-package-docs
cd ~/my-package-docs
npm init -y
npm install -D "$tarball"
npx lume-docs init
```

Keep the tarball or pin an exact source revision so collaborators can reproduce the installation.

## Create your first guide

The `init` command writes two files, refusing to overwrite existing ones:

```text
lume.config.mjs
docs/
  index.md
```

Edit `docs/index.md` with your project introduction:

```markdown
# My package

A short explanation of what it does.

## Usage

Start with the smallest working example.
```

Build and inspect the result:

```sh
npx lume-docs check
npx lume-docs build
npx lume-docs preview
```

Open the URL printed by preview (loopback port 4173 by default). The generated site is in `dist-docs/`.

## What's next?

- Use [Markdown and metadata](writing.md) to add pages.
- Organize a larger site with [navigation](navigation.md).
- Keep editing locally with [watched preview](preview.md).
- If you already have a documentation site, start with [migration](migration.md) rather than overwriting it with `init`.
