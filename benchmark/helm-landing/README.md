# Generate a command index before building

Generate an ordinary Markdown page when your command reference has Markdown inputs and only the landing page needs custom logic. This recipe leaves the command pages alone. The index links each command by its source title using the same local links a hand-written page would use.

## Try it with the pinned Helm command reference

The files come from [Helm's documentation repository](https://github.com/helm/helm-www/tree/25911ba879bbdc9f5329a2b185d5aa92127290a3/docs/helm) at commit `25911ba879bbdc9f5329a2b185d5aa92127290a3`, tree `4891224057c4442274c7a8a8d94e9e8ae0331edc`. Keep the [upstream MIT notice](https://github.com/helm/helm-www/blob/25911ba879bbdc9f5329a2b185d5aa92127290a3/LICENSE) with the working copy. Use a fresh disposable directory. From this Lume Docs repository:

```sh
recipe="$PWD/benchmark/helm-landing"
work="$(mktemp -d)"
git clone --no-checkout https://github.com/helm/helm-www.git "$work/upstream"
git -C "$work/upstream" checkout --detach 25911ba879bbdc9f5329a2b185d5aa92127290a3
git clone --no-checkout https://github.com/sathvikc/lume-docs.git "$work/lume-docs"
git -C "$work/lume-docs" checkout --detach 21ffa00b6de1bb5933c53e54522a4d746a569a6d
(cd "$work/lume-docs" && npm pack --ignore-scripts --pack-destination "$work")

mkdir -p "$work/consumer/docs/helm"
cp "$work/upstream/docs/helm/"*.md "$work/consumer/docs/helm/"
cp "$work/upstream/LICENSE" "$work/consumer/HELM-LICENSE"
cp "$recipe/prepare.mjs" "$recipe/lume.config.mjs" "$work/consumer/"
cd "$work/consumer"
npm install --ignore-scripts "$work/lume-docs-0.44.1.tgz"
node prepare.mjs && npx --no-install lume-docs check --all-links
node prepare.mjs && npx --no-install lume-docs build
npx --no-install lume-docs preview
```

Open `http://127.0.0.1:4173/helm/` to browse 59 commands. Leave `docs` as the source directory so Helm’s existing `/helm/*.md` links resolve from the source root. The checked config turns on `frontmatter` for Helm’s titles, uses `headingIds: 'github'` for unprefixed heading fragments, and opts into `search: 'body'` so readers can look up prose under command headings. Use `search: true` for a smaller title-and-heading index. To check a project mount, set `HELM_DOCS_BASE=/sample/` on both the build and preview commands and open `/sample/helm/`.

For authoring, start `node prepare.mjs && npx --no-install lume-docs preview --watch`, then rerun `node prepare.mjs` after changing filenames or titles. The watcher reads the generated Markdown as an ordinary source file. Keep preparation in the project’s own commands or CI. Use `node prepare.mjs && npx --no-install lume-docs serve` for the separate request-time mode. Restart serve after edits.

The script owns just `docs/helm/index.md` and recognizes it by the comment in its YAML header. It refuses an existing handwritten file or symlink, validates every filename and title before writing, publishes through a staging file, and skips identical writes. The accepted headers follow this pinned export, including its one `slug` field. Run one preparation at a time in a local project. A bad title leaves the last generated index intact. Lume Docs separately validates the entire Markdown graph and keeps its last successful watched output if content fails to build. Source edits and preparation are separate saves, so a watcher can observe them at different times.

## Where this fits

The upstream category metadata points to an MDX landing whose imported `DocCardList` renders category cards. The recipe replaces that concrete task with a list of command links. Card presentation, Docusaurus sidebar behavior and MDX execution are outside the recipe. Lume Docs handles titles, headings, link validation, navigation and rendering after preparation. The command Markdown, including its generated footers, stays byte-identical.

Use Lume Docs’ directory navigation for a sidebar group, CSS and theme settings for presentation, snippets for including source as text, `highlightCode` for code styling, and `pageLinks` for extra links alongside an existing article. Reviewed demos are for intentional interactive examples. Generated TypeDoc or OpenAPI Markdown can enter through the same file-based build workflow. An external source-preparation step fits the Helm index because the variation is one author-owned file upstream of validation.

Starlight plugins can update site configuration and install Astro integrations during setup. VitePress exposes page/render/output hooks for work tied to those phases. Docusaurus separates gathering data in `loadContent` from registering routes in `contentLoaded`. unified’s `parse`, `run` and `stringify` compose syntax-tree processors, and Lume Docs already uses unified internally. The Helm job needs none of those lifecycle contracts because its input and output are files. Keep this as a recipe and reconsider a public hook when a real adopter needs a step that cannot happen before the CLI starts. [Starlight reference](https://starlight.astro.build/reference/plugins/) · [VitePress reference](https://vitepress.dev/reference/site-config#build-hooks) · [Docusaurus lifecycle APIs](https://docusaurus.io/docs/api/plugin-methods/lifecycle-apis) · [unified reference](https://unifiedjs.com/explore/package/unified/).

## Reproduce the checks

Copy `verify.mjs` from the recipe into the same consumer. For the browser checks, install Playwright Core 1.61.1 in a separate tooling directory and pass its absolute `index.mjs` path and your Chromium executable. The probe modifies files in the disposable consumer.

```sh
cp "$recipe/verify.mjs" .
npm install --prefix "$work/browser" --ignore-scripts playwright-core@1.61.1
node verify.mjs "$work/upstream/docs/helm" "$work/browser/node_modules/playwright-core/index.mjs" /usr/bin/chromium
HELM_DOCS_BASE=/sample/ node verify.mjs "$work/upstream/docs/helm" "$work/browser/node_modules/playwright-core/index.mjs" /usr/bin/chromium
```

## Results

The installed tarball came from Lume Docs 0.44.1 commit `21ffa00b6de1bb5933c53e54522a4d746a569a6d`, tree `540f73f33645ae9db0398e284a3a15d501d66df9`. The 117-file artifact was 293,082 bytes compressed and 927,286 bytes unpacked (SHA-256 `9d946ae8f75caf8f7e7c6ef0ff889e964ef499e2a0931f6accc548ba6a511490`). The recipe uses Node’s standard library and lives outside the published package. Playwright is used only by this verification script.

The CLI checked and built 60 reading pages with no source assets. At each mount, the 60 pages and the search page returned identical HTML bytes from the built preview, request-time CLI and public `serve()` API with only `/helm/` selected for startup prerender. Chromium exercised the landing, native skip link and keyboard activation at a 375 px viewport with JavaScript disabled, an upstream “See also” link, the `#synopsis` target, the script-free search list and a working prose query with JavaScript enabled. The actual MDX and category JSON were refused as unsupported content files when added to the disposable source tree. The probe confirmed content and file modification time stayed unchanged after a redundant prepare. Ownership, symlink, malformed title and markup-in-title controls preserved the previous content. Watched preview refreshed a changed title, retained the last good revision after malformed YAML, and refreshed on repair. All 59 Markdown inputs matched their pinned bytes again at the end of each run.

| HTML bytes before compression | `/` | `/sample/` |
| --- | ---: | ---: |
| Landing | 8,135 | 8,996 |
| Body search page | 85,229 | 87,693 |
| Title-and-heading search page | 39,663 | 42,127 |

The index was 2,561 bytes at both mounts (SHA-256 `9faf3ec57787002b781ea6a973f58124a2dd3ec7f9a187a94ffe1c5a448df5c9`). Body search adds 45,566 bytes of HTML for this corpus at each mount. The package bounds search at 20,000 entries or 4 MiB of generated link markup. See the [search reference](../../docs/reference/search.md).

Node 24.22.3, npm 11.19.1 and headless Chromium 156.0.8078.79 were used on one shared Linux machine. The recorded times are single wall-clock samples per mount, including process startup for the preparation and CLI commands. Watch times include polling and browser reload.

| Local wall time in ms | `/` | `/sample/` |
| --- | ---: | ---: |
| Prepare | 86 | 57 |
| CLI check | 697 | 715 |
| CLI build | 1,107 | 1,000 |
| Watch edit to visible | 1,041 | 1,018 |
| Watch repair to visible | 867 | 853 |

The experiment covers this command corpus on loopback. The upstream shell, other Helm sections, exact card fidelity and a full accessibility audit were outside its scope. The Lume Docs repository also passed all 136 tests and its own check and build at both standard bases.
