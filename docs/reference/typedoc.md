# Generate an API reference with TypeDoc

Use a separate build-time generator for API reference pages rather than copying declarations into your guides. [TypeDoc](https://typedoc.org/) follows exported TypeScript symbols; [typedoc-plugin-markdown](https://www.typedoc-plugin-markdown.org/docs/options) emits ordinary Markdown. Lume Docs then handles the site, checked links, navigation and search.

## Setup

Start with the [short recipe](../../content/guide/writing.md#generate-an-api-reference). Use your real public entry points, including each supported subpath when appropriate. For Lume SSR's declaration files, these are `types/index.d.ts`, `types/jsx-runtime.d.ts`, `types/jsx-dev-runtime.d.ts`, `types/jsx.d.ts`, `types/render.d.ts` and `types/utils.d.ts`. TypeDoc uses your project's TypeScript config. Add `"tsconfig": "tsconfig.json"` explicitly if needed.

The tested build-time versions are TypeDoc 0.28.20, typedoc-plugin-markdown 4.14.1 and TypeScript 5.9.3. Keep the project lockfile. These are dev tools, not Lume Docs dependencies. No TypeDoc, TypeScript or library source runs in the browser.

An authored guide stays in `docs/index.md`; TypeDoc owns only `docs/api/`. Never point its `out` at your entire documentation tree when using `cleanOutputDir: true`.

Example `lume.config.mjs`:

```js
export default {
  title: 'My library',
  source: 'docs',
  search: 'body',
  headingIds: 'github',
  navigation: [
    { title: 'Guide', pages: [{ file: 'index.md' }] },
    { title: 'API reference', directory: 'api' }
  ]
};
```

A directory group automatically discovers the generated Markdown files. The source guide can link to `api/index.md`. Do not place TypeDoc reflection JSON, original source code or other private build artifacts in the Markdown tree. Lume Docs does not run TypeDoc as part of its build; keep the generation step explicit in your scripts:

```json
{
  "scripts": {
    "docs:api": "typedoc --options typedoc.json",
    "docs:build": "npm run docs:api && lume-docs check && lume-docs build"
  }
}
```

Use your deployment base in the usual Lume Docs config. If you edit a declaration, rerun TypeDoc; Lume Docs watched preview observes the generated Markdown changes, not the upstream TypeScript dependency graph.

## Keep API references by release

Generate each release from its own pinned declaration or source snapshot, into a separate dedicated folder. Do not regenerate an older API reference from the latest version's declarations. TypeDoc must use the public entry points of that release. Keep the previous release available when you add new API types.

For example, the tested Lume SSR setup uses two separate generated folders and collections:

```js
export default {
  title: 'Lume SSR',
  entry: '/api/',
  headingIds: 'github',
  search: 'body',
  collections: [
    {
      label: '0.4.0', source: 'docs/api-0.4.0', entry: '/api/',
      navigation: [{ title: 'API reference', directory: '.' }]
    },
    {
      label: '0.3.8', source: 'docs/api-0.3.8', entry: '/v038/',
      navigation: [{ title: 'API reference', directory: '.' }]
    }
  ]
};
```

The version chooser links to the same relative Markdown file in the other release when it exists; otherwise it labels the other release's entry as its introduction. The two search pages only index their own release. An added public type is not silently invented in older docs. The site entry in this example is `/api/` (plus your deployment base).

### Shorter symbol titles for new API pages

By default TypeDoc writes titles like `Function: renderToString()`. If you prefer the symbol name itself, add this to each release's **TypeDoc** config:

```json
{
  "pageTitleTemplates": { "member": "{name}" }
}
```

This [official TypeDoc Markdown plugin option](https://www.typedoc-plugin-markdown.org/docs/options/display#pagetitletemplates) keeps signatures and file paths intact. In the measured two-release API site, it improved symbol lookup without changing Lume Docs search. It does not make every query precise: generic type names, common names and mixed prose queries can still rank imperfectly.

Prefer this option when starting a new reference. It changes page H1 text, so already-published H1 fragment links may change even though page routes and lower headings remain the same. Keep the original title template for existing references unless you have audited bookmarks and explicitly preserved needed anchors or redirects with the [migration guidance](migration.md). When both fragments must remain available, add explicit [heading aliases](navigation.md#preserve-old-and-current-heading-fragments-together) for reviewed old/current IDs. This works with the directory navigation above; there is no automatic old-fragment migration.

## What to check

- TypeDoc's default list formats avoid raw HTML anchors in tables. The tested setup uses no custom or HTML anchors, no MDX, no arbitrary HTML and no generated source links (`disableSources: true`). Other plugin routers, comment markup, custom anchors or table formats may need adaptation; run `lume-docs check` rather than disabling sanitization. Existing site heading mode and route choices should not be changed without reviewing old bookmarks.
- Read TypeDoc's warnings. In the Lume SSR fixture, 17 warnings identify referenced helpers that are not public exports, including `ResolvedChild`, `JSXPropsArgs`, `StreamOptions` and `DocumentOptions`. These are not automatically expanded into public API pages. Keep authored explanations or links to your pinned public declaration source for context; do not suppress warnings or widen your public API just to make a generator happy.
- Keep authored usage guides. Generated signatures are useful reference material, not proof of runtime behavior or a substitute for good examples, release notes, migration guidance or accessibility testing.
- Generate into a clean dedicated directory before building, so removed or renamed exports cannot leave old pages and search entries behind.

The [adoption evidence](https://github.com/sathvikc/lume-docs/blob/main/docs/design/ADOPTERS.md#generate-api-references-with-typedoc) checks actual public declarations from Lume SSR and mitt, re-exports, overloads, root/subpath builds, deterministic output and a controlled declaration addition/removal. The external content is not shipped as part of Lume Docs.
