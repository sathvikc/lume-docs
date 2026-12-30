# Theme customization details

[Reference index](README.md) · [Quick start](../../content/guide/install.md)

## Customize the site

Nothing is required. The default theme includes navigation, an outline, previous/next links and light/dark colors. Change only what you need:

```js
theme: {
  brand: 'My library',
  logo: 'branding/logo.png',
  css: 'branding/theme.css',
  links: [{ text: 'Guide', href: '/guide/' }, { text: 'GitHub', href: 'https://github.com/owner/repo' }],
  announcement: 'Version 2 is available.',
  footer: 'Built by our team.'
}
```

Local link paths refer to existing page routes without the deployment base; links are checked and rewritten for root or subpath hosting. Logo is an optional raster image; visible brand text is its accessible label. All text is escaped. Use `toc: false`, `pager: false` or `sourceLink: false` to hide those regions. The main documentation navigation stays available. Use `logo: false`, `links: []` or empty announcement/footer text to clear inherited values in a collection.

Use `logo: { light: 'branding/logo-light.png', dark: 'branding/logo-dark.png' }` when the artwork differs between color schemes. Both paths must be local raster files. The browser selects one through the native picture element using its system color-scheme preference, matching the default theme. The visible brand remains the link's accessible name. A single path and `false` work as before. Match the images' proportions to avoid layout shifts when the scheme changes. A custom theme with its own manual color toggle needs its own matching styling; this option follows the browser preference, not a custom class. Both assets are tracked during watched preview; they are public, content-addressed files after building.

Set `favicon: 'branding/icon.png'` inside `theme` to add a browser-tab icon to reading pages, including pages with trusted demos. The file must be a local `.png` or `.ico` relative to the project root, outside the output directory and without symlinks. The generated link uses the deployment base and a content-addressed URL. Identical theme assets with the same extension share a file. Watched preview rebuilds when the icon changes and keeps the previous valid build if the file is deleted.

A collection can use its own icon path or set `favicon: false` to omit the inherited link. Without a link, browsers may still look for `/favicon.ico` at the origin root. Search, redirects and error pages omit the icon link.

Put CSS in your project (outside the generated directory). It loads after the built-in stylesheet; file paths are checked, and each stylesheet is copied as a content-addressed static asset. CSS is trusted site-author code, not reader-supplied Markdown. It can affect accessibility; test custom colors in both themes. CSS dependencies are not bundled: avoid remote imports, or reference existing published assets using URLs relative to the served `/_lume/` directory. For example:

```css
:root {
  --accent: #6b21a8;
  --lume-font: system-ui, sans-serif;
  --lume-content-width: 900px;
}
@media (prefers-color-scheme: dark) {
  :root { --accent: #e9a8ff; }
}
```

Public color tokens: `--bg`, `--text`, `--muted`, `--line`, `--accent`, `--panel`. Layout tokens: `--lume-font`, `--lume-font-size`, `--lume-site-width`, `--lume-content-width`, `--lume-sidebar-width`, `--lume-toc-width`, `--lume-gap`. Mobile and tablet layouts adapt automatically. More advanced CSS can style the semantic header, nav, article, aside and footer.

For version collections, set site-wide `theme` once and add a collection's own `theme` only for its differences. Individual values replace the site defaults, while collection CSS layers after site CSS. Set CSS to a path or ordered array of paths. Theme customization itself adds no client JavaScript unless you enable the optional copy controls.

### Add an edit or feedback link to each page

Use `theme.links` for the same header links everywhere. Use `theme.pageLinks` when a link depends on the page. For example, point edits at your docs directory on the branch that accepts contributions and include the published route in an issue title.

```js
// lume.config.mjs
const repo = 'https://github.com/owner/project';

export default {
  theme: {
    pageLinks({ file, route }) {
      return [
        { text: 'Edit this page', href: repo + '/edit/main/docs/' + file },
        { text: 'Report a problem', href: repo + '/issues/new?title=' + encodeURIComponent(route) }
      ];
    }
  }
};
```

The function gets a frozen object with the source-relative `file` (such as `guide/setup.md`), final `route` (such as `/start/`, without the deployment base), page `title` and `collection` label (`undefined` for single-source sites). Treat the title as author-supplied text. Return an array of links or `[]` to omit the region. For example, set `theme: { pageLinks: () => [] }` on an archived collection to keep just its pinned source link.

Links appear in order after the article and any source link, before the pager. Style the list with `.page-links`. As in the header, labels are escaped, and destinations must be absolute HTTP(S) URLs without credentials or existing page routes such as `/guide/` without a query or fragment. Lume adds the base to local routes. It does not fetch external links.

Use only trusted config modules. The function has Node privileges. Keep it deterministic and free of side effects. After site validation, `check` and `build` each call it once per Markdown page (including home layouts), in collection and reading order, awaiting each result. Watch rebuilds do the same. An error stops the run before output replacement. The function never runs in `inspect` or the browser. [Why this extension is small](https://github.com/sathvikc/lume-docs/blob/main/docs/design/DECISIONS.md#0200--links-at-the-end-of-an-article).

## Language navigation

For an explicitly configured language link, write `{ text: 'العربية', href: '/ar/', lang: 'ar', dir: 'rtl' }`. The same validated settings work for per-page links. Set `lang` to the label and destination language; `dir` is optional and not inferred. An explicit language link to the current route gets `aria-current="page"`. Routes must still resolve to generated documents or safe absolute HTTP(S) URLs. This is static link navigation, not locale detection or automatic translation matching. For page-specific equivalent translations use the site-level [translations groups](configuration.md#link-translated-pages). Set `messages.siteLinks` to a translated label such as Languages when the header links are used for language navigation.


## Print styles

The built-in theme uses a print-only media rule: ordinary reading pages omit navigation controls, use light paper colors, wrap code and display tables without horizontal scrolling. The RTL rule isolates inline code only when printing. Closed disclosures stay closed; open them in the browser before printing if desired. Your configured custom CSS loads afterward and may override these defaults. Use browser Print/Save as PDF; Lume Docs does not generate PDFs or combine the book automatically. Complex tables, long code, images, layouts and trusted demos need preview review. See the [short print guide](../../content/guide/theme.md#print-a-documentation-page).


## Copy fenced code

Set `theme.copyCode: true` to add optional copy buttons; default false, independently overridable for collections. Only ordinary pages with rendered block code get the local copy script and style, never search, errors, redirects or trusted-demo pages. The shared Lume.js runtime is loaded only where an optional enhancement needs it. The script inserts native controls only when a secure context exposes Clipboard.writeText and native Element.checkVisibility works; a direct trusted user activation writes that block's textContent, including rendered newline, whitespace and shell prompt characters. It does not remove line numbers or prompts, interpret Markdown metadata, modify source text, read the clipboard, request permissions or use an insecure fallback. Syntax highlighting is separately opt-in; line-number widgets are not built in. A failed or unavailable browser write leaves manual selection available. Visibility is rechecked before writing and reporting an asynchronous result. The checks cover browser-reported layout, CSS visibility, opacity and skipped content plus hidden elements and closed disclosures; they do not prove arbitrary visual occlusion, clipping or paint coverage.

The optional interface strings are `copyCode`, `codeCopied`, `copyFailed` in messages; omitted values retain English language/direction metadata. Status is a visible live region and focus stays on the native button. Controls stay within their disclosure, are hidden in print, and are styled by `.lume-copy-controls`. Your custom CSS loads afterward. The script is a fixed local asset, compatible with a host's script-src self policy; a host that blocks it or a reader without JavaScript still sees the same code, with no inactive buttons. Browser Clipboard API support and permission behavior vary. See the [short guide](../../content/guide/theme.md#optional-copy-buttons).


## Optional build-time syntax highlighting

Plain code remains the default. Set `theme.highlightCode` to a trusted
function that receives a frozen `{code, language, file, route, collection}`
object for a language-marked code block and returns text tokens (or
`undefined` to keep it plain). Async callbacks work. Each token must
contain nonempty `text` and may specify a single `className` beginning
with `lume-syntax-` followed by 1–64 lowercase letters, digits or hyphens.
Tokens must reconstruct the exact rendered code text, including whitespace
and final newline. Never split a Unicode surrogate pair across tokens; use code points (for example, iteration with `for...of`) instead of UTF-16 code-unit slicing. Invalid output fails check and build. This protects rendered text, not invalid source-byte encodings. The generated
spans contain only inert text and class attributes; no highlighter HTML,
scripts, URLs or inline styles are accepted. Inline and unlabelled code
remain plain. A collection can set `highlightCode: false` to opt out.

For an optional pinned Shiki setup, copy [highlight-shiki.mjs](highlight-shiki.mjs)
and [highlight-shiki.css](highlight-shiki.css) into your project and install
`npm install -D --save-exact shiki@4.8.2`. Import the adapter in config:

```js
import highlightCode from './highlight-shiki.mjs';

export default {
  theme: { highlightCode, css: 'highlight-shiki.css' }
};
```

The example uses a fixed high-contrast dark code panel in either site
color scheme. Unsupported languages, oversized blocks and tokenizer
text mismatches remain plain. This is an author-side dependency only;
Lume Docs has no mandatory highlighter. It does not add browser JS,
line numbers or language-specific Markdown syntax. Choose a contrasting
palette if writing your own CSS.
