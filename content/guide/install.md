---
title: Quick start
description: Install Lume Docs and build your first documentation site.
---

Start with a new folder and create a documentation site from one Markdown file. The result is ordinary HTML and CSS.

## Requirements

Node.js 20 or later and npm. Use a writable project folder; no frontend framework or web server is required.

## Install

Create a project folder (or use your package's repository) and add Lume Docs as a development dependency:

```sh
mkdir -p ~/my-package-docs
cd ~/my-package-docs
npm init -y
npm install -D lume-docs
npx lume-docs init
```

Lume Docs is in 0.x, so a minor version can change behavior. npm records the version you installed in `package.json` and `package-lock.json`; read the [release notes](../release-notes.md) before you upgrade.

## Try an unreleased checkout

To test a change that is not on npm yet, build a tarball in the Lume Docs checkout:

```sh
npm ci
tarball="$PWD/$(npm pack --silent)"
```

Then, in your documentation project, install it in place of the npm package:

```sh
npm install -D "$tarball"
```

Keep the tarball or pin an exact source revision so collaborators can reproduce the installation.

## Create your first guide

The `init` command writes two files, refusing to overwrite existing ones:

```text
lume.config.mjs
docs/
  index.md
```

The generated config includes a type annotation for editor completion. TypeScript is optional; no extra installation is needed to build. Edit `docs/index.md` with your project introduction:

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

Open the printed URL (normally `http://127.0.0.1:4173/`). You should see “My package” with a Usage heading and the default navigation. The output is in `dist-docs/`; press Ctrl-C to stop preview.

## What's next?

- Use [Markdown and metadata](writing.md) to add pages.
- Organize a larger site with [navigation](navigation.md).
- Keep editing locally with [watched preview](preview.md).
- If you already have a documentation site, start with [migration](migration.md) rather than overwriting it with `init`.

[Detailed reference on GitHub](https://github.com/sathvikc/lume-docs/blob/main/docs/reference/authoring.md).
