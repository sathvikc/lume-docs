# Lume Docs

Turn Markdown into a documentation site you can host anywhere that serves static files. Write `.md` or `.markdown` files, run a build, and upload the HTML and CSS. Readers do not need JavaScript. [Lume SSR](https://github.com/sathvikc/lume-ssr) renders pages; [Lume.js](https://github.com/sathvikc/lume-js) powers optional features such as search and code copy.

## Example

Write `docs/index.md`:

```markdown
# My package

A small tool for useful things.

## Usage

Start with an example.
```

With Lume Docs installed, run:

```sh
npx lume-docs build
npx lume-docs preview
```

Open the printed URL (normally `http://127.0.0.1:4173/`). Your page has navigation, a heading outline and a light/dark theme. The static site is in `dist-docs/`.

Alternatively, `npx lume-docs serve` renders pages on request locally without writing the static site. It loads and validates your sources once at startup. Static build remains the normal publishing path.

## Install

Requires Node.js 20 or later and npm. A development checkout is not an npm release. For an independently published version, verify the version on [GitHub Releases](https://github.com/sathvikc/lume-docs/releases) and the npm registry before installing it. To try this exact checkout, build a local tarball:

```sh
npm ci
tarball="$PWD/$(npm pack --silent)"
```

In a new project folder (do not run this inside the generator checkout):

```sh
npm init -y
npm install -D "$tarball"
npx lume-docs init
```

`init` creates `lume.config.mjs` and `docs/index.md`. Edit your Markdown and run the example commands above. Use [Quick start](content/guide/install.md) for the complete walkthrough.

## When it fits

Use it for a package manual, an open-source project or versioned documentation. Start with the defaults; add custom CSS, navigation, local search or version collections only when needed. It is not an MDX component framework, CMS or hosting service.

## Documentation

- <a name="try-it"></a>[Quick start and watched preview](content/guide/install.md), [preview and publish](content/guide/preview.md).
- <a name="optional-landing-pages"></a>[Writing pages](content/guide/writing.md) and [landing-page example](content/examples/index.md#landing-page).
- <a name="configure"></a><a name="help-search-engines-find-published-docs"></a>[Configuration](content/reference.md) and [deployment](content/guide/preview.md).
- <a name="inspect-a-source-before-migrating"></a><a name="import-existing-github-docs"></a><a name="keep-existing-routes"></a>[Migration](content/guide/migration.md) and [navigation](content/guide/navigation.md).
- <a name="build-multiple-documentation-versions"></a>[Documentation versions](content/guide/versions.md).
- <a name="customize-the-site"></a><a name="add-an-edit-or-feedback-link-to-each-page"></a>[Themes and page links](content/guide/theme.md).
- <a name="local-search"></a>[Local search](content/guide/search.md).
- <a name="source-downloads-and-examples"></a><a name="optional-trusted-runnable-examples"></a>[Examples and source downloads](content/examples/index.md).
- [CLI commands](content/reference/cli.md), [JavaScript API](content/reference/api.md), [safety](content/reference/security.md) and [detailed reference](docs/reference/README.md).

## Status

The project is in 0.x development. Its own documentation is built with Lume Docs: `npm ci`, `npm run check`, `npm run build`, then `npm run preview`. A local build does not deploy the site. See [release notes](content/release-notes.md) and [adoption evidence](docs/design/ADOPTERS.md) for what has been tested.

## Contributing

See [Contributing](CONTRIBUTING.md) for tests and [release checks](.github/RELEASE_CHECKLIST.md). [MIT license](LICENSE).
