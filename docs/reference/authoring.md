# Authoring and preview details

[Reference index](README.md) · [Quick start](../../content/guide/install.md)

## Try it

In the project where you want to write docs:

```sh
npm install -D lume-docs
npx lume-docs init
npx lume-docs build
npx lume-docs preview
```

To try an unreleased checkout instead, install a tarball as described in [Quick start](../../content/guide/install.md#try-an-unreleased-checkout). Open the printed local URL. For editing, run `npx lume-docs preview --watch` instead; it builds once and rebuilds when content, configured assets or linked snippet files change. Ordinary open reading pages reload after a successful rebuild, using a small watch-only same-origin HEAD poll. This is a full-page reload; focus and scroll follow normal browser behavior. Search, trusted demos, redirects, error pages and browsers with JavaScript disabled require manual refresh. Nothing is injected into files on disk or into ordinary preview. Valid watched reads use a stable owned output generation; missing reads during build replacement retry for up to five seconds, then return a script-free 503 with manual recovery. A genuine missing page still returns the generated 404. Broken links or invalid files leave the last valid site available, with an error in the terminal; correcting the file triggers another build. When another build temporarily holds the output lock, watch retries automatically with an increasing delay capped at four seconds; invalid content is retried only after a new edit. The watcher refuses to traverse symlinked source or asset ancestors. Like the build checks, this is not protection against a hostile local process replacing files between checks. If you change configuration (or its imported modules), restart preview. Both modes listen only on loopback; an optional port can appear before or after `--watch`. The watch mode writes the same owned output as `build`; it does not publish anything or treat pages as drafts. Do not deploy that directory while editing unpublished material. For a draft branch, keep its worktree and output separate from the published checkout.

By default, link and image validation reports the first failure using the collection label (if any), source-relative filename, and the Markdown parser's one-based usage line and column, including the offset of an enabled YAML frontmatter block. A reference-style link identifies its use in the text rather than its definition. Landing-page metadata links report a zero-based array field such as `hero.actions[0].link` or `features[1].link`; other generated nodes without positions report that no source position is available. Error messages distinguish unresolved pages, heading fragments, images and malformed or unsupported URLs. Query values and destinations containing an `@` delimiter (including an encoded variant) are omitted, and control characters are escaped in diagnostic text. This is log hygiene, not general secret detection or a change to URL validation. See [CLI troubleshooting](../../content/reference/cli.md#fix-broken-links).

`check --all-links` (or `check(config, cwd, { allLinks: true })`) collects independent link/image diagnostics in the existing traversal order after the source graph is available. It reports at most 100 and explicitly says when additional errors exist. Invalid configuration, filesystem or parse prerequisites remain fatal, and other validation (including unused declared link exceptions when URL errors exist) waits for repair. It does not fetch links or write output; if no URL errors occur, the usual full check continues. API callers receive an `AggregateError` with individual errors. Build, watch and ordinary check retain first-error behavior. This is not a report of every possible project error.

For documentation imported from other generators, add `frontmatter: true` to the site config (or a collection). Put `---` on the first line and close the YAML block with another `---` line. Both delimiters allow trailing spaces or tabs. The block supplies plain text `title` and `description`. The title becomes the visible heading, tab title and default navigation label. An explicit navigation label still wins. Existing Markdown behavior is unchanged unless enabled. Each collection inherits the site setting when omitted or null. Use `frontmatter: false` to turn it off for a collection. The generator ignores unknown keys and rejects malformed YAML, explicit tags, aliases and drafts. Routes, ordering and draft workflow remain explicit and separate. See [real adopter checks](https://github.com/sathvikc/lume-docs/blob/main/docs/design/ADOPTERS.md).

## Optional callouts

Use `callouts: true` in trusted configuration (or override it with a boolean on a collection). The default is false.

```markdown
> [!NOTE]
> Use the default configuration first.
```

Only the fixed uppercase NOTE, TIP, IMPORTANT, WARNING and CAUTION markers on their own first line of a top-level blockquote are supported. The generated `aside role="note"` has a visible text label, not a live alert role or an extra complementary landmark. Ordinary Markdown inside passes through the same sanitizer and link validation as the rest of the page. Code examples, literal/escaped text, nested quotes, unknown alert types and other generator dialects are not interpreted. CSS hooks are `.lume-callout` and the corresponding lowercase type (for example, `.lume-callout-warning`); no icon library or JavaScript is required. The optional small stylesheet is appended only when a collection or site enables the feature. This is not a general directive, MDX or raw HTML parser.

## Optional landing pages

Enable `frontmatter: true` and set `layout: home` on a Markdown page (including a collection's entry page). The normal header, version chooser, search link, and browsable documentation stay available. The landing page has a wider content area instead of the article sidebars and pager.

```yaml
---
layout: home
title: My package
description: Build something useful.
hero:
  tagline: A small tool for everyday tasks.
  actions:
    - text: Get started
      link: guide/setup.md
    - text: GitHub
      link: https://github.com/example/project
features:
  - title: Quick setup
    details: Start with the defaults.
    link: guide/setup.md
  - title: Flexible
    details: Customize when you need to.
---
```

Add normal Markdown below the closing delimiter. The hero title uses `title` (or `hero.text` if no title is supplied); without either, the usual Markdown title rules apply. Actions and cards are optional, up to 24 each. Links use the regular checked Markdown-source or output routes, including fragments, and support HTTP(S) and mailto links. No raw HTML, custom component, hero image, icon, or client JavaScript is required or interpreted. The shared CSS theme can override `--lume-home-width` and the semantic landing classes. Without `layout: home`, pages retain the normal documentation layout.

See [real adopter checks](https://github.com/sathvikc/lume-docs/blob/main/docs/design/ADOPTERS.md) for selected documentation from Starlight, VitePress, MkDocs and Docusaurus, and [format and authoring priorities](https://github.com/sathvikc/lume-docs/blob/main/docs/design/COMPATIBILITY.md) for what works now, what is missing and how a separate optional editor could work. Markdown is the default; other source formats and a WordPress-style portal are not implemented.


## Linked code examples

Set `snippets` in trusted configuration to list the public code that Markdown may display. The key is a simple name (up to 64 ASCII letters, digits, underscores, dots or hyphens, starting with a letter, digit or underscore). A string value names a whole file; an object can name a region. Paths are project-relative and must be regular, UTF-8 files outside output and every docs source. Symlinks, absolute paths and traversal are refused. The source path never comes from Markdown.

```js
snippets: {
  hello: 'examples/hello.js',
  setup: { file: 'examples/full.js', region: 'setup' }
}
```

~~~~markdown
```js snippet=setup
```
~~~~

Use an empty code fence with a language and exactly one `snippet=name` metadata token. If this option is not set, ordinary Markdown rendering is unchanged. If enabled, a missing name, invalid metadata or nonempty fence is an error. Code is inserted as literal code text, never parsed as Markdown, executed, imported or added to the body search index. The optional theme.highlightCode hook can color the resulting block without altering its text.

For a region, use matching, standalone marker lines: `// #region setup` and `// #endregion setup` (JS-style); `#region setup` and `#endregion setup` (hash-style, with optional space after the hash); or `<!-- #region setup -->` and `<!-- #endregion setup -->` (HTML-style). The end name is optional; if present it must match. Region markers must have unique names, be closed and not nested. The selected region must contain nonblank text. The two marker lines are excluded from a region; whole-file examples keep them. An initial UTF-8 BOM is removed, line breaks are normalized to LF, indentation is preserved, and the usual code block has a final newline.

The limits are 128 named entries per collection, 2 MiB per UTF-8 source file, 8 MiB of distinct source files per collection, 64 KiB per included snippet, and 128 references or 512 KiB of included code per page. Each collection declares its own allowlist; there is no site-wide allowlist when using collections. Watched preview tracks those configured files and leaves the last good output in place if a file or region becomes invalid.

A snippet's rendered text is public, but the source file itself gets no URL unless separately opted into downloads. Keep credentials, private files and other unpublished material out of the allowlist. This is a code-example tool, not a Markdown include engine or a security boundary against trusted config or hostile concurrent filesystem modification.


## Alternative code examples

Use the [visible default and native disclosure recipe](../../content/guide/writing.md#show-alternative-commands) for several interchangeable commands or language examples. The default stays readable immediately; all alternatives are present as ordinary fenced Markdown and can be opened without scripts. Keep the disclosure summary in the page's language, do not hide required steps, and use the actual author-reviewed commands. Snippet fences also use the existing linked-code mechanism; this is not a new syntax, tab widget, automatic command conversion or stored cross-page choice.

[VitePress code groups](https://vitepress.dev/guide/markdown#code-groups), [Starlight tabs](https://starlight.astro.build/components/tabs/) and [Docusaurus code-block tabs](https://docusaurus.io/docs/markdown-features/code-blocks) solve the same display problem using framework-specific components or Markdown extensions. In a controlled migration of the first two actual code groups from [VitePress getting started, pinned revision 82705dd](https://github.com/vuejs/vitepress/blob/82705dd4c47e349ca05fab497283b5fa618f43b7/docs/en/guide/getting-started.md) (MIT), raw code-group markers remained literal in Lume Docs. Explicit labels and a disclosure preserve exactly all 11 authored commands without adding a renderer feature. At 320px in Chrome, the English sample article dropped from 1,573px with all variants visible to 607px initially; fully expanded it was 1,658px. The RTL sample had author-written Arabic headings/summaries, not a translation of the upstream guide. Keyboard activation and navigation worked with JavaScript off and on at root and subpath. This is a measured example, not a general UX or accessibility guarantee. No runtime change is necessary.

## Optional inline semantics

`inlineSemantics: true` recognizes exact lowercase attribute-free `<kbd>…</kbd>`, `<sub>…</sub>` and `<sup>…</sup>` pairs in a parsed inline Markdown parent (paragraph, heading, table cell or nested ordinary inline formatting/link). It constructs only those semantic nodes before the existing sanitizer and checked link pass; no raw HTML parser or new sanitizer rules are enabled. Nested pairs within one parent are bounded to 16 levels. An unsupported or mismatched direct raw-tag child discards pending pairs in that parsed parent; raw HTML inside separately parsed formatting may instead be stripped while a valid outer pair survives. After a mismatch or depth-limit reset, later independently matched pairs can still render. Unrecognized raw HTML follows the existing fallback path. Whole raw HTML blocks, attribute variants, escaped markup and code literals are not interpreted.

The site and each collection accept a boolean; omission inherits the site value and `false` explicitly disables it. The default is false, so existing output is unchanged. Native browser styling applies, and custom theme CSS can style these elements normally. The first H1 outside generated footnotes still becomes a plain page title, with working native footnote references if present. Later headings can retain these elements. Heading IDs and search text remain based on visible text, not a mathematical parser or screen-reader speech guarantee.
