---
title: Writing pages
description: Author portable Markdown, add metadata, and link pages and assets.
---

Write a Markdown file, link to it, and run `npx lume-docs check`. Start with normal Markdown before picking an option below.

- [Link to a page or section](#link-to-a-page-or-section)
- [Keep code examples in sync](#keep-code-examples-in-sync)
- [Images and downloadable assets](#images-and-downloadable-assets)

## Markdown files

Each `.md` or `.markdown` file becomes a page. Both suffixes are case-insensitive and use the same Markdown parser. Use one `index` or `README` file per directory; two files with the same resulting route are rejected.

Use ASCII letters, digits, underscores, hyphens and periods in file names. A page named `guide/usage.md` normally builds at `/guide/usage/`. Routes can also be [set explicitly](navigation.md).

Markdown and GFM work: headings, lists, tables, task lists, fenced code, footnotes and local images. Code displays as text, never executes.

Use `- [ ]` and `- [x]` for read-only checklists. The generated checkbox keeps its Markdown state. Give each item a short visible description or a meaningful image alternative; the checkbox takes its accessible name from that adjacent content. Subsequent paragraphs and child tasks are separate.

## Optional keyboard keys and subscripts

Set `inlineSemantics: true` to preserve these three bare HTML-style inline tags in otherwise ordinary Markdown:

```markdown
Press <kbd>Ctrl</kbd>+<kbd>C</kbd>.
Water is H<sub>2</sub>O. Ten squared is 10<sup>2</sup>.
```

Use exact lowercase matched pairs without attributes. Their contents can include ordinary inline Markdown, and nested pairs work up to 16 levels within the same inline parent. The browser renders native keyboard, subscript and superscript elements; no script or special stylesheet is required. Code examples and escaped tags remain literal. Arbitrary HTML, malformed pairs, attributes, and whole raw HTML blocks are not enabled. The option defaults to false.

## Optional callouts

Set `callouts: true` in your site config to turn GitHub-style alert blockquotes into readable, labeled notes:

```markdown
> [!TIP]
> Keep the first example small.
```

> [!TIP]
> Keep the first example small.

Use `NOTE`, `TIP`, `IMPORTANT`, `WARNING` or `CAUTION` on its own marker line at the start of a top-level blockquote. Links, lists and fenced code inside remain normal checked Markdown. Unknown, nested, escaped and same-line markers stay literal. The default is off; custom CSS can style `.lume-callout` and its type class (for example `.lume-callout-tip`). Reading requires no script.

## Write useful titles and headings

The first H1 outside generated footnotes becomes the page title; later headings form the outline. Footnote references in the title remain usable links; navigation and search use the title text without their reference numbers. Metadata can override the title and navigation can set its own label.

## Optional page metadata

Enable `frontmatter: true` in your config, then start a file with:

```yaml
---
title: Using the library
description: Learn the basic API.
---
```

Write Markdown below the closing delimiter. Unknown keys are ignored; invalid YAML, explicit tags, aliases and draft pages fail. Keep drafts outside published sources.

A page with `layout: home` can add a hero, buttons and feature cards. The [landing-page recipe](../examples/index.md#landing-page) shows the same approach used here.

## Link to a page or section

```markdown
[Setup](install.md)
[Theme options](theme.md#color-and-layout-tokens)
[Overview](../index.md)
```

Links and heading fragments are checked and rewritten for the deployment base. Use ordinary heading slugs. With the default safe heading IDs, you can also paste the exact fragment from a generated heading link, including its `user-content-` prefix. If the fragment also matches a source slug on that page, the source slug wins. For links between pages, use the source filename with the copied fragment, such as `theme.md#user-content-color-and-layout-tokens`. See [migration](migration.md) for old bookmarks.

Broken or unsafe links stop the build. External links are preserved, not fetched or validated for availability.

## Keep code examples in sync

Use the same file for your working example and the docs instead of maintaining two copies. List the public source file in trusted configuration:

```js
snippets: {
  hello: 'examples/hello.js',
  setup: { file: 'examples/full.js', region: 'setup' }
}
```

Reference its name in an empty code fence (use the language you want displayed):

~~~~markdown
```js snippet=hello
```
~~~~

A named region uses `// #region setup` and `// #endregion setup`, one marker per line. The builder copies the code between them without executing it. Watched preview updates when that source changes.

Only explicitly listed public files outside the docs and output can be used. The file is not downloadable unless you also configure a download. The rendered code is public; never list secrets or private files. See the [live sample](../examples/index.md#smallest-configuration) and [detailed rules on GitHub](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/docs/reference/authoring.md#linked-code-examples).

For optional one-click copying of the exact displayed fence, see [copy buttons](theme.md#optional-copy-buttons). Do not put shell prompt markers in copy-ready commands unless you want readers to receive them.

## Show alternative commands

Keep the most useful command visible. For several equivalent alternatives, use a native disclosure with a plain-text summary and ordinary fenced code:

~~~~markdown
**npm**

```sh
npm install my-package
```

<details>
<summary>Other package managers</summary>

**pnpm**

```sh
pnpm add my-package
```

**Yarn**

```sh
yarn add my-package
```

</details>
~~~~

Readers can expand the alternatives with the keyboard or pointer, without JavaScript. Use separate labels and actual tested commands; don't automatically rewrite package-manager syntax. For just two short variants or information everyone needs to read, show both directly. No tab preference is stored. Only this restricted top-level disclosure pattern is supported; arbitrary HTML and nested disclosures are not enabled.

## Reuse a section across pages

For shared prose, keep an ordinary Markdown part and assemble your pages as a separate build step. The [optional composition recipe](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/docs/reference/markdown-parts.md) takes a short JSON list of pages and their parts. It produces checked Markdown and a local line map for troubleshooting. Keep each release's parts separate; there is no automatic include syntax or template engine in Lume Docs.

## Generate an API reference

If your library has TypeScript source or declaration files, generate its API pages with [TypeDoc](https://typedoc.org/) and [typedoc-plugin-markdown](https://www.typedoc-plugin-markdown.org/), then build them alongside your hand-written guides. Lume Docs does not need to run TypeScript.

Install the build tools in your library project:

```sh
npm install -D --save-exact typedoc@0.28.20 typedoc-plugin-markdown@4.14.1
```

This combination was tested with TypeScript 5.9.3. Keep your existing compatible TypeScript version or pin 5.9.3 for the tested setup. Create `typedoc.json`:

```json
{
  "entryPoints": ["src/index.ts"],
  "plugin": ["typedoc-plugin-markdown"],
  "out": "docs/api",
  "readme": "none",
  "entryFileName": "index",
  "hidePageHeader": true,
  "hideBreadcrumbs": true,
  "disableSources": true,
  "cleanOutputDir": true
}
```

Use your actual public entry points (for example `types/index.d.ts`). Reserve `docs/api` for generated files only: TypeDoc cleans that directory on each run. Add its folder to your site's existing navigation with `{ title: 'API', directory: 'api' }` and link to `api/index.md` from your guide. Enable `headingIds: 'github'` if you want to preserve generated heading fragments.

```sh
npx typedoc --options typedoc.json
npx lume-docs check
npx lume-docs build
```

Run all three commands again when the public API changes. TypeDoc's warnings are still important, and Markdown links and headings must pass Lume Docs' checks. For versioned API docs, generate each release from its own pinned declarations into separate collections. For new API references, TypeDoc's `pageTitleTemplates: { member: "{name}" }` can make symbol titles easier to find; changing existing titles may change their heading bookmarks. See the [tested setup and limits](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/docs/reference/typedoc.md).

## Generate an HTTP API reference

If you have an OpenAPI description, use a build-time Markdown generator instead of maintaining a second copy of your HTTP contract. The optional [OpenAPI recipe](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/docs/reference/openapi.md) starts from bundled local JSON, generates one page per operation, and uses the same directory navigation, checked links and search as other Markdown. Run the recipe before `lume-docs check` and `lume-docs build`.

The generated reference is static. It does not make API calls, run the example requests, or require an interactive API console.

## Images and downloadable assets

Place local raster images (PNG, JPEG, GIF, WebP, AVIF, ICO) and supported PDF or text files inside the source tree. Use relative references and meaningful alternative text. Uppercase or mixed-case supported file suffixes work with the local HTTP servers; links still use the exact filename. Remote images and arbitrary raw HTML are not rendered.

Already have an SVG diagram or logo? Keep the original outside the docs tree and export a PNG with your drawing tool or [resvg](https://github.com/linebender/resvg) before building. For example, with Liberation Serif installed:

```sh
resvg --width 1600 --background white --serif-family "Liberation Serif" --font-family "Liberation Serif" diagrams/flow.svg docs/images/flow.png
```

Use the font your diagram needs and adjust the width for its detail. Open the PNG and check that every label and arrow survived; missing fonts can erase labels without stopping conversion. Link to the PNG, not the SVG. Only convert reviewed, trusted source files, not arbitrary uploads. When publishing a converted third-party diagram, retain its applicable license and required attribution. See the [real diagram migration study](https://github.com/sathvikc/lume-docs/tree/evolution/lume-docs/benchmark/svg-migration) for reproducible settings and limitations.

For source code outside the Markdown tree, use [explicit inert downloads](../examples/index.md#source-downloads). Keep secret or private files outside all publishing inputs.

## Keep diagrams in sync

Mermaid and Graphviz fences display as code, not drawings. Generate a local PNG with your diagram tool before building. Give the diagram useful alternative text, explain its important relationships nearby, and link to the full-size image for small screens.

Keep one diagram source. For example, use trusted Graphviz DOT in `diagrams/flow.dot` outside the docs tree and create the output directory `docs/images/`:

```sh
dot -Tpng -Gdpi=144 -Gbgcolor=white diagrams/flow.dot -o docs/images/flow.png
```

Set `snippets: { flow: 'diagrams/flow.dot' }` in your config. In Markdown:

````markdown
![Client requests the API, which reads from the store](images/flow.png)

[Open full-size diagram](images/flow.png)

The API receives requests from the client and reads from the store.

```dot snippet=flow
```
````

Regenerate the PNG and check the description whenever the source changes, then run Lume Docs. The linked fence follows the source file, but Lume Docs does not run Graphviz or check whether the PNG is stale. Use reviewed local diagram input, not untrusted user diagrams, and keep important links as ordinary Markdown links rather than embedded image interactions. For tall drawings, see [printing diagrams](theme.md#print-a-documentation-page).

## Write occasional equations

Lume Docs does not typeset LaTeX or raw MathML. For inline formulas, prefer readable plain text or Unicode; put an exact TeX expression in backticks. For longer formulas, a fenced `math` block preserves the source as selectable text, not a rendered equation.

If an occasional display formula needs a visual, generate a local PNG before running Lume Docs. Keep a meaningful text equivalent and the original source beside it. For example, in a separate Python environment with `matplotlib==3.10.8` installed, create `docs/equations/` and run:

```python
from matplotlib import rc_context
from matplotlib.mathtext import math_to_image

with rc_context({"text.usetex": False, "savefig.facecolor": "white",
                 "savefig.transparent": False}):
    math_to_image(r"$\frac{a}{b}$", "docs/equations/fraction.png",
                  dpi=200, format="png", color="black")
```

Then write ordinary Markdown:

````markdown
![a divided by b](equations/fraction.png)

The denominator b must not be zero.

```math
\frac{a}{b}
```
````

[MathText](https://matplotlib.org/3.10.8/users/explain/text/mathtext.html) handles a subset of TeX without running a TeX engine. Use trusted author-written expressions, check each rendered image, and keep the original source if a macro is unsupported. No Python or math library is needed by the site or its readers.

Images are not semantic math. For equation-heavy documentation, prefer a tool that renders accessible MathML; see [W3C guidance on images of math expressions](https://www.w3.org/WAI/tutorials/images/textual/). Lume Docs does not offer that rendering today.

## A readable default

The default page has navigation, an outline, previous/next links and keyboard-focusable scrollable tables/code. Reading needs no JavaScript.

[Detailed reference on GitHub](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/docs/reference/authoring.md).
