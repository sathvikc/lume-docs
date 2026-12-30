# Reuse sections across Markdown pages

If several packages need the same description, keep that text in one Markdown part and compose the pages before building Lume Docs. This is an optional build-time recipe, not a new Markdown dialect. Ordinary authoring and [linked code snippets](../../content/guide/writing.md#keep-code-examples-in-sync) remain unchanged.

## Use a small composition file

Save [the recipe](compose-markdown.mjs) as `compose-markdown.mjs` in your project. It uses only Node's standard library. Keep your reviewed text in a separate `parts/` directory; for example, `parts/index.md`, `parts/web-title.md`, `parts/react-title.md` and `parts/shared/api-note.md`. Each is ordinary Markdown. Include the page title in the first part.

Create `pages.json` with one entry per generated document. The listed parts are joined in that order.

```json
[
  {
    "page": "index.md",
    "parts": ["index.md"]
  },
  {
    "page": "web.md",
    "parts": ["web-title.md", "shared/api-note.md"]
  },
  {
    "page": "react.md",
    "parts": ["react-title.md", "shared/api-note.md"]
  }
]
```

Run:

```sh
node compose-markdown.mjs pages.json parts generated-docs
npx lume-docs check
npx lume-docs build
```

Point your normal Lume config at `source: 'generated-docs'`. Navigation, search, heading IDs and checked links use the generated Markdown. Choose a new, unused output directory. The recipe stages the full replacement, verifies the previous file inventory and SHA-256 of every generated page, and only then removes obsolete generated pages. It refuses hand edits, missing files, extra files/directories, symlinks and invalid or obsolete maps. Never put hand-written pages in it. If a prior map is rejected, keep that directory and generate into a new one after review; do not edit the map to bypass the check.

## Links, versions and troubleshooting

- The recipe copies text; it does not rebase links. Relative links in generated Markdown resolve from the **generated page**, not the part's file. For shared material, prefer source-root Markdown links such as `/api/providers.md` pointing to an existing page in the same collection, or reviewed HTTPS URLs. Adapt imported links explicitly. A successful check cannot prove that an existing target is the one you intended.
- Headings use normal generated IDs and duplicate-heading suffixes; review existing bookmarks when combining sections. A reference definition or heading can affect other parts in the joined document. Do not duplicate titles or definitions.
- For separate releases, keep separate parts and plans pinned to those releases. Generate each into its own source directory and use normal [collections](navigation.md#build-multiple-documentation-versions). Do not accidentally feed old docs from a moving current partial. Link to the original pinned sources when migrating.
- If check reports a source line, it really is a line in the generated Markdown. The hidden `generated-docs/.lume-parts.json` maps that line to the contributing local part. Find the range containing the reported line in `pages[filename].ranges`; the part line is `sourceStart + line - start`. Column is unchanged within copied lines. The version-2 map includes the generated page hash and input hashes, not invented original-upstream coordinates. In adapted content it identifies the reviewed local copy. The map is not published.
- Run composition again whenever a part changes. Watched preview sees the generated directory, not your upstream parts. It does not run the recipe for you.

The recipe accepts complete UTF-8 Markdown parts in a single local input directory, with no BOM or leading YAML frontmatter. It rejects absolute, traversal, symlink and URL paths, non-Markdown inputs, common unresolved include markers (even in code examples) and output collisions, including inconsistent case in ancestor directories. Names are ASCII-only. Limits are 256 pages, 32 parts per page, 256 KiB per part and 4 MiB of composed Markdown. It does not process nested includes, template variables, other formats, remote sources, raw components or arbitrary preprocessing. Lume's usual Markdown sanitization still applies. Use a trusted local project without concurrent writers. The hashes detect accidental changes, not a deliberately forged map; this is not a hostile filesystem sandbox.

For occasional reuse, linking to one shared page is simpler. For larger systems with rich includes and source-relative rewriting, use a trusted dedicated preprocessing step and check its generated Markdown. The [Iconify adoption proof](https://github.com/sathvikc/lume-docs/blob/main/docs/design/ADOPTERS.md#compose-shared-markdown-parts) tests two real source snapshots and a shared reference, without introducing a core include syntax.
