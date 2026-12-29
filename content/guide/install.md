---
title: Quick start
description: Install the current development package and build your first documentation site.
---

Start with a new folder and create a documentation site from one Markdown file. The result is ordinary HTML and CSS.

## Requirements

Node.js 20 or later and npm. Use a writable project folder; no frontend framework or web server is required.

A development checkout is not an npm release. If the maintainer has published the version you want, check [GitHub Releases](https://github.com/sathvikc/lume-docs/releases) and the npm registry before installing that exact version. Otherwise, install a local tarball as shown below.

## Install a published version

For example, if the maintainer has published 0.45.0, check `npm view lume-docs@0.45.0 version` and confirm that exact release in the project repository. Then run `npm install -D lume-docs@0.45.0` in your docs project. If the registry returns 404, that version is unavailable; use the checkout instructions below instead.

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

[Detailed reference on GitHub](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/docs/reference/authoring.md).
