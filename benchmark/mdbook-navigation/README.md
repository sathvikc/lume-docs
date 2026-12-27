# Keep the order of an existing mdBook chapter list

**Decision:** use ordinary explicit navigation, not a new `SUMMARY.md` importer or special navigation mode.

The real [mdBook guide's `SUMMARY.md`](https://github.com/rust-lang/mdBook/blob/fa459cce6a11308d9e8e522ea98e7e194dc8ce65/guide/src/SUMMARY.md) at commit `fa459cce6a11308d9e8e522ea98e7e194dc8ce65` (MPL-2.0; [license](https://github.com/rust-lang/mdBook/blob/fa459cce6a11308d9e8e522ea98e7e194dc8ce65/LICENSE)) defines a nested Format → Configuration chapter group. The declared leaf order is General, Preprocessors, Renderers, Environment variables. Alphabetical directory navigation would place Environment variables first. The guide also has an actual empty Draft chapter destination under a different branch. The official [mdBook summary format](https://rust-lang.github.io/mdBook/format/summary.html) distinguishes numbered/nested chapters and draft entries.

## Use explicit groups

Select the actual chapters to publish. Do not treat the summary file, empty draft destination, omitted sibling chapters or external links as new local pages. Present a parent chapter as the first reading page in its group; the native disclosure title itself is a control rather than a link. A nested group preserves both the parent chapter and the linear reading order. For this **reviewed six-page subset** (Format parent, Configuration parent and its four complete leaf chapters), the ordinary configuration looks like this:

```js
entry: '/format/',
headingIds: 'github',
navigation: [{ title: 'Reference guide', pages: [{
  title: 'Format', pages: [
    { file: 'guide/src/format/README.md', title: 'Format', route: '/format/' },
    { title: 'Configuration', pages: [
      { file: 'guide/src/format/configuration/README.md', title: 'Configuration', route: '/format/configuration/' },
      { file: 'guide/src/format/configuration/general.md', title: 'General', route: '/format/configuration/general/' },
      { file: 'guide/src/format/configuration/preprocessors.md', title: 'Preprocessors', route: '/format/configuration/preprocessors/' },
      { file: 'guide/src/format/configuration/renderers.md', title: 'Renderers', route: '/format/configuration/renderers/' },
      { file: 'guide/src/format/configuration/environment-variables.md', title: 'Environment variables', route: '/format/configuration/environment-variables/' }
    ] }
  ]
}] }]
```

Keep Markdown in its repository-relative layout inside the selected source directory. The six copied files are byte-identical to the pinned source. Opt into the existing `githubSource` mapping for exactly six omitted linked files that have been verified to exist at that commit. Run `check --all-links` before build. The broader initial attempt that also selected Introduction reported [eight link errors](initial-check.txt), including a generated `format/theme/index.html` destination. Do not automatically reinterpret those old HTML URLs, generate drafts, execute mdBook preprocessors, or invent source paths. Select and review content separately; this proof does not claim raw HTML, embedded code, includes or all upstream rendering semantics are preserved. Original public `.html` bookmarks need explicit HTTP redirects on the host you control, ideally retaining valid fragments; Lume Docs directory routes do not preserve those filenames by guessing. The selected entry is `/format/`, not the original book's homepage. Set each historical/translated collection's explicit order independently rather than assuming its summary matches another release.

## Actual proof

Installed Lume Docs 0.44.4, tar SHA-256 `e04cf8262dc33a93638888b0f2207cfd62c96190b541b01899c0d065cadeb352`, Node 24.24.0 and Chrome 156.0.8078.4:

- Root `/` and project mount `/pkg/`: both check/build succeeded; eleven generated files per mount. All six source-route/sidebar links retain the reviewed order, the active reading link is visible, and previous/next links match the same depth-first list on every page. Four browser contexts (24 reading-page cases) covered actual request-time and selected startup-prerender delivery, JavaScript disabled at 320px. Keyboard opens the collapsed Configuration disclosure and activates the native `#html-renderer-options` heading link. The actual internal Preprocessors link and pinned omitted Markdown link remain correct. No reading script is needed.
- All 36 public GET/HEAD pairs across both serving modes match the corresponding static build bytes (HEAD status and empty body). Eight invalid navigation builds (duplicate, traversal, external and omitted pages at both mounts) failed and retained every last-good file. Existing watched-preview/history and version/locale behavior is unchanged; this source-only proof does not rerun a historical-version migration or add a separate watched config test.
- No source, package, runtime, version or dependency changed. This is not a complete mdBook migration, public host redirect test or accessibility certification.

## Replay

Retrieve the exact paths listed in [the receipt](results.json) from the pinned mdBook checkout. Install the approved Lume Docs package in an isolated consumer. Use a fresh work directory, local Playwright Core and Chromium executable:

```sh
node benchmark/mdbook-navigation/verify.mjs MDBOOK_CHECKOUT EMPTY_WORK INSTALLED_LUME_DOCS PLAYWRIGHT_INDEX_MJS CHROME
```

The verifier checks each source blob before copying, does not modify the source or execute upstream code, and retains only local generated files and measurements. Preserve the applicable license/notices for any published copy. No upstream documents are redistributed in this benchmark.
