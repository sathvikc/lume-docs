---
title: Themes and page links
description: Customize the look and navigation without replacing the renderer.
---

The default theme works without configuration. Set only what you need.

The default theme works without any settings. Start with a name and logo if you need branding; add CSS only when the built-in colors or layout don’t fit.

## Branding and page regions

```js
theme: {
  brand: 'My package',
  logo: 'branding/logo.png',
  css: 'branding/theme.css',
  links: [
    { text: 'Guide', href: '/guide/install/' },
    { text: 'Repository', href: 'https://github.com/owner/project' }
  ],
  announcement: 'Read the latest release notes.',
  footer: 'Built by our team.'
}
```

Use a local raster logo, labeled by the visible brand. Keep CSS inside the project, outside output. Hide optional regions with `toc: false`, `pager: false` or `sourceLink: false`. Navigation stays available. Header links must be valid routes or HTTP(S) URLs.

If your logo has separate light and dark artwork, use `logo: { light: 'branding/logo-light.png', dark: 'branding/logo-dark.png' }`. The browser selects the image using your system color preference, with no JavaScript.

To add a browser-tab icon to your reading pages, put a PNG or ICO file in your project and set `theme.favicon` to its path, for example `'branding/icon.png'`. Lume Docs publishes the icon at the configured base. A version or language collection can set its own icon or use `favicon: false` to omit the inherited icon link.

## Color and layout tokens

Your CSS loads after the built-in CSS. Use public tokens instead of rebuilding the layout.

```css
:root {
  --accent: #14695e;
  --lume-content-width: 740px;
  --lume-sidebar-width: 218px;
}

@media (prefers-color-scheme: dark) {
  :root { --accent: #86dfca; }
}
```

| Color | Layout |
| --- | --- |
| `--bg` | `--lume-font` |
| `--text` | `--lume-font-size` |
| `--muted` | `--lume-site-width` |
| `--line` | `--lume-content-width` |
| `--accent` | `--lume-sidebar-width` |
| `--panel` | `--lume-toc-width` |
| | `--lume-gap` |
| | `--lume-home-width` |

Test contrast, keyboard focus and small screens in both color schemes. CSS is trusted author code, not bundled; avoid remote imports.

Table body cells can wrap long words on narrow screens. When a table or code block still needs more room, tab to it and use the arrow keys to scroll it sideways.

This site uses those same tokens and semantic classes. See the [actual theme source](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/site/theme.css).

## Optional copy buttons

Enable copy buttons for fenced code blocks if your readers frequently copy commands or examples:

```js
theme: { copyCode: true }
```

This is off by default. On a secure site (HTTPS or local preview where supported), a small local script adds a Copy code button when the browser supports both clipboard writing and native visibility checks. It copies the displayed code text, including indentation, prompts and trailing newline. It never executes code, reads the clipboard or saves a preference. If copying is unavailable or fails, select the code manually.

Use `copyCode: false` in a collection to turn off an inherited setting. Supply `messages.copyCode`, `messages.codeCopied` and `messages.copyFailed` for translated button and status text. Without JavaScript, the same code remains readable and selectable. Trusted demo pages keep their separate security policy and do not add these buttons.

## Page-specific links

Add `theme.pageLinks` when links depend on each page rather than being the same on every page:

```js
theme: {
  pageLinks({ file, route }) {
    return [
      {
        text: 'Edit this page',
        href: 'https://github.com/owner/project/edit/main/docs/' + file
      },
      {
        text: 'Report a problem',
        href: 'https://github.com/owner/project/issues/new?title='
          + encodeURIComponent(route)
      }
    ];
  }
}
```

Use the real contribution branch. The frozen argument contains `file`, `route`, `title` and `collection` (when present). Return valid links or an empty array.

The function runs once per Markdown page during check and build, may return a promise, and must be trusted deterministic code. Errors stop replacement. It never runs in the browser or `inspect`.

## Collection-specific themes

Site theme values are inherited. A collection can override individual fields; collection CSS loads after shared CSS. Use `logo: false`, `links: []`, or empty announcement/footer text to clear inherited values.

Custom renderers, general plugins and visual admin editing are not implemented.

[Detailed reference on GitHub](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/docs/reference/theme.md).


## Print a documentation page

Use your browser's Print or Save as PDF command on a reading page. The default print style uses the paper width for the article, hides navigation controls, keeps text dark on a light background and wraps long code and table cells instead of clipping horizontally. Expand any optional examples you want included before printing.

Tall diagrams may split across pages. If your `images/` directory is reserved for diagrams, this optional rule in your [custom theme CSS](#branding-and-page-regions) fits tall images into a 200 mm height limit for an A4-oriented print layout without changing the screen layout. Narrow the selector to your diagram files and adjust the limit for your paper size.

```css
@media print {
  article img[src*="/images/"] {
    max-height: 200mm;
    width: auto;
    height: auto;
    break-inside: avoid-page;
  }
}
```

Your trusted custom CSS can override these rules with `@media print`. Review the browser preview, especially for very wide tables, long code, images or trusted demos. Print layout and PDF accessibility depend on the browser; Lume Docs does not create a PDF service or an entire printable book.


## Optional syntax highlighting

Code is plain and readable by default. If you want build-time syntax
colors without browser JavaScript, use a trusted `theme.highlightCode`
tokenizer and local CSS. The [optional Shiki recipe](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/docs/reference/theme.md#optional-build-time-syntax-highlighting)
uses an exact installed version and keeps code text and copy behavior
unchanged. Unsupported languages stay plain.
