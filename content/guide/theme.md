---
title: Themes and page links
description: Customize the look and navigation without replacing the renderer.
---

The built-in theme is intended to work without customization. Set only the properties you need.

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

A logo is a local raster file and visible brand text provides its label. CSS paths must be inside the project and outside the generated output. Set `toc: false`, `pager: false` or `sourceLink: false` to hide those regions. Main documentation navigation remains available. Header links are checked existing routes or absolute HTTP(S) URLs.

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

Keep contrast, focus outlines, long code blocks and small-screen layouts usable in both color schemes. Custom CSS runs as site-author code and may affect accessibility. Generated styles are content-addressed assets, not a CSS bundler; avoid remote imports.

This site uses those same tokens and semantic classes. See the [actual theme source](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/site/theme.css).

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

Use the real branch that accepts contributions. The function receives a frozen object containing `file`, `route`, `title` and the collection label, when present. Local routes must exist; links must not contain credentials or unsafe schemes. Return an empty array to omit the region.

The function runs once per Markdown page during check and build, and can return a promise. An error stops output replacement. It never runs in the browser or in `inspect`. Use only trusted deterministic code.

## Collection-specific themes

Site theme values are inherited. A collection can override individual fields; collection CSS loads after shared CSS. Use `logo: false`, `links: []`, or empty announcement/footer text to clear inherited values.

General plugin lifecycles, arbitrary theme renderer replacement and visual admin editing are not implemented. Lume Docs favors explicit, small extension points that can be validated.
