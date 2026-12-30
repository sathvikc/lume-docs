# Migration details

[Reference index](README.md) · [Quick start](../../content/guide/install.md)

## Inspect a source before migrating

```sh
npx lume-docs inspect                  # docs/ in the current project
npx lume-docs inspect website/docs     # select another relative source folder
npx lume-docs inspect docs --json      # deterministic inventory for scripts
```

This read-only report is useful before writing a Lume config. It never loads `lume.config.mjs`, another generator's config, includes or executable source, and never fetches a link or writes files. Select each collection separately. It uses the same safe relative paths, supported suffixes, hidden-entry skip and symlink refusal as the build. An unsupported filename, symlink or unreadable source is an error; findings themselves do not set a nonzero exit status.

- **Markdown candidate:** `.md` and `.markdown` (case-insensitive). The report flags possible leading YAML metadata, invalid or ignored top-level keys in that mode, possible directive/import markers outside code examples, and raw HTML that requires review (including restricted patterns that may work with an explicit option). Inspect does not execute or load config. These are review hints, not a dialect parser.
- **Asset:** a recognized raster, PDF or text suffix. Content is not decoded.
- **Unsupported document/file:** other suffixes, including MDX, remaining Markdown suffixes, reStructuredText, AsciiDoc and notebooks. Their bodies are not parsed.
- **Unscanned Markdown:** invalid UTF-8, possible malformed/draft metadata, parser failure, or exceeded scan limits (2 MiB per file, 64 MiB total). The inventory refuses more than 20,000 nonhidden entries. Hidden and special entries are counted where encountered, not traversed.

File-like Markdown references are compared with files actually selected, including conventional uppercase relative legal filenames such as `LICENSE`, `COPYING-MIT` and `NOTICE` even without an extension. Missing source targets, unsafe URL forms and unsupported images are flagged. The report provides paths and one-based source lines for findings. Code-fence bodies and inline code are not searched. Directives/HTML hidden in other syntax, nested metadata, generated routes, heading/anchor fidelity, site configuration, plugins, and the meaning of a rendered page are not validated. The conventional-file hint skips explicit directory/fragment forms and targets with an apparent matching Markdown page. Configuration is not read, so an explicit external or local mapping may already resolve a reported target. Ordinary directory-style or unknown extensionless routes are not guessed. No findings does not mean a successful import. Use `check` after adapting files and configuring Lume; review the actual resulting site before publishing. See the [compatibility evidence and boundaries](https://github.com/sathvikc/lume-docs/blob/main/docs/design/COMPATIBILITY.md).

## Non-ASCII filenames and old URLs

The source-path and configured-route grammars deliberately use ASCII segments. An unsupported filename fails even with an explicit navigation route. Unicode content and GitHub-compatible heading IDs are independent of this restriction.

1. Preserve the original source outside the collection. Record reviewed, unique ASCII filenames and asset paths; check case, normalization and file/directory collisions.
2. Rewrite relative Markdown link destinations against that exact map. Decode each URL segment once; do not treat a plus as a space or accept encoded separators or traversal. Review links to omitted files separately rather than silently dropping them.
3. Inspect and check the copied source. Verify published headings, code, assets and links in the generated site.
4. If you control the old HTTP origin, configure exact server-side redirects for old URLs. The built-in route redirects and existing provider exporter intentionally reject Unicode and percent-encoded path segments. Verify your actual host's handling of encoded paths. A redirect whose Location has no fragment allows the browser to inherit the incoming fragment ([RFC 9110 §10.2.2](https://www.rfc-editor.org/rfc/rfc9110.html#section-10.2.2)); a retired heading still needs its own alias. A different origin or an old hash-based route cannot be fixed by these HTTP rules alone.

The [pinned Chinese documentation study](https://github.com/sathvikc/lume-docs/blob/main/benchmark/unicode-path-migration/README.md) includes a reproducible, reviewed five-page copy and a loopback-only redirect verifier. It is not a generic filename importer or provider configuration. Original repositories with many such paths still need an explicit map; no automatic rename, Unicode route support or hosted redirect compatibility is claimed.

## Import existing GitHub docs

If your Markdown files are copied unchanged from a GitHub repository, set `githubSource` to map existing branch links to the local pages or to the exact pinned source. Keep the original repository-relative file layout inside `source`.

```js
githubSource: {
  repository: 'owner/project',
  commit: '0123456789012345678901234567890123456789',
  refs: ['main'],
  externalFiles: ['SECURITY.md', 'examples/demo.js']
}
```

Use the real full commit SHA. `refs` lists explicit branch or tag names to translate. Included documents stay local; excluded files must be listed in `externalFiles` to resolve against GitHub. An imported file may instead be mapped to an existing local page by `localRoutes`, for example `localRoutes: { 'CHANGELOG.md': '/changelog/' }`. This opt-in mapping changes both relative source links and links to the matching pinned GitHub file. List a file in either `externalFiles` or `localRoutes`, not both. Mapped files must be omitted from the collection; their targets and any link fragments must exist. This is useful for shared content alongside pinned docs. A misspelled document or local heading still fails the build. Each page has a pinned source link. See the [Lume-SSR example](../../examples/lume-ssr-docs/README.md) for a complete real documentation import.

## When the source is not Markdown

Convert reviewed source in a separate directory, rather than renaming files or running another project's build configuration. Inventory unsupported constructs before conversion; map headings and cross-links explicitly, and review the actual derived text, code blocks and assets before publication. Keep original source files and licenses separate from the generated Markdown.

A [real Requests reStructuredText example](https://github.com/sathvikc/lume-docs/blob/main/docs/design/ADOPTERS.md#0220-a-real-restructuredtext-migration-without-executing-sphinx) demonstrates this approach with a sandboxed external reader, an explicit mapping and the installed Lume Docs CLI. It is deliberately not a generic converter: its include-dependent page is refused, remote badges become links and Sphinx navigation/symbol inventories are not generated. No Python or Pandoc dependency is required for ordinary Lume Docs builds. AsciiDoc and MDX remain unsupported native input.

For trusted AsciiDoc pages, the [Apache Camel migration study](https://github.com/sathvikc/lume-docs/tree/main/benchmark/asciidoc-migration) uses Asciidoctor in SECURE mode, then Pandoc’s sandboxed HTML reader to write ordinary GFM. Review explicit cross-reference mappings, restore code fence languages and old heading IDs with `headingAliases`, keep licensed raster assets, and rewrite unsupported layout extensions into portable blocks. The tested Java/XML/YAML tabs become labeled sequential examples; notes become labeled blockquotes. A separate real component page with includes is refused, not partially converted.

SECURE does not make the HTML safe to publish: the controlled test retained include paths as links and raw script markup. Neither sentinel’s contents appeared in the output, and no loopback requests occurred; the test did not trace filesystem reads. Do not run arbitrary AsciiDoc, load third-party extensions, copy unknown includes, publish intermediate HTML or use this pinned recipe as an untrusted upload service. Review and validate the final Markdown and actual site.
