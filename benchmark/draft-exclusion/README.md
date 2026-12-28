# Draft metadata: keep the strict boundary

**Decision:** retain the existing `draft: true` refusal. Draft exclusion is useful to maintainers working ahead of a release, but omitting a Markdown page alone would promise more than this generator can safely deliver. Keep draft files **and their assets** outside the publishing source; use a separate worktree and output for editing unpublished material. This study is not a portal or a new API.

## Real workflows, not a feature checklist

- [Piiano Learning's Starlight workflow, discussion #2545](https://github.com/withastro/starlight/discussions/2545): a maintainer's unpublished pages were explicitly listed in the sidebar. Production refused the missing draft slug. Other maintainers reported that the refusal had prevented an accidental release with missing documentation; an optional sidebar plugin was the compromise. These are reported experiences, not our reproduction of that project.
- [Explicit navigation in MkDocs, issue #3971](https://github.com/mkdocs/mkdocs/issues/3971): a maintainer with a large hand-ordered sidebar uses draft files for work in progress and reported broken navigation links to excluded pages. This is a concrete competing workflow, not evidence that every MkDocs version behaves that way.
- [GONDI's public documentation workflow](https://github.com/gondixyz/docs): its README describes unreleased pages marked as drafts, images in a separate asset tree and explicit sidebar entries. Reviewed the public description only; no third-party source copied, built or executed.

Official contracts differ: [Starlight](https://starlight.astro.build/reference/frontmatter/#draft) auto-excludes draft pages from production and rejects explicit sidebar slugs for them; [Docusaurus](https://docusaurus.io/docs/api/plugins/@docusaurus/plugin-content-docs) distinguishes development-only drafts from still-accessible unlisted pages; [MkDocs](https://www.mkdocs.org/user-guide/configuration/#draft_docs) has pattern-based draft pages available in local serve, with a clean mode matching build. Neither a hidden sidebar nor a `noindex` marker is publication exclusion. Lookups: 2026-12-28. No claim about their asset privacy or hosted delivery was tested.

## Actual installed Lume Docs 0.44.8

The [0.7 metadata decision](../../docs/design/DECISIONS.md) chose refusal over accidental disclosure. The 0.13.1 decision corrected delimiter handling; without `frontmatter: true`, metadata is ordinary Markdown. `src/index.js` collects raster, PDF and TXT assets independently of reading-page references. Explicit downloads outside the source also deliberately publish files; snippets and trusted configuration are author-selected inputs, not draft-aware. A page may share assets with published pages or use relative references independently of a directory. There is no current page-to-asset publication ownership contract. Automatically removing unreferenced assets would break intentional direct asset URLs; guessing which files belong to a draft is not a workable default.

[Probe](probe.mjs) uses two authored Markdown pages and controlled text markers, not an imported adopter project. Tested the exact package at `4ab0a85a50a6ca90a08ebb9f7407ed7196ee69fb` (archive SHA-256 `57f224a8c20eb6af74888db9a2f392759519ecebcef059876380110fda91eae3`), Node 24.24.0, root and `/pkg/`, body search, sitemap and an explicit redirect. The [corrected receipt](results-watch-corrected.json) records both bases; the [original receipt](results.json) is retained. The original watch recovery wait could match the startup message, so the corrected probe waits for each new rebuild and checks changed content before restoring the original. All other receipt fields agree:

- Adding an unlinked permitted TXT asset publishes it byte-for-byte. No draft page is needed for this witness.
- Adding a `draft: true` reading file and its asset makes `check`, `check --all-links`, `build`, and CLI `serve` fail. The Node serve API with a selected prerender route also refuses; all 14 previous static files per base stay unchanged.
- Turning frontmatter off renders the draft marker as ordinary Markdown, including it in the body-search page. Do not use this as a workaround.
- Moving both draft files into an unconfigured sibling `unpublished/` directory and rebuilding yields exactly the original 14 files per base. Navigation, search, manifest, sitemap, redirect and reading pages retain their original bytes; the request-time server with one prerendered route serves expected pages and returns 404 for the draft, its asset and its outside-source location (14 GET/HEAD pairs across both bases).
- Marking an **already published** page as draft during watched preview rejects the rebuild and still serves its previous content. A corrected, visibly changed page is served after a new successful rebuild; restoring the original triggers another new rebuild and recovers the exact previous output. A failed build is not an unpublish action; never deploy the stale directory. An existing request-time server keeps its loaded snapshot until restarted.

For a real project, keep `docs/` as the publishing source and move unpublished documents **with their assets** into a sibling folder or separate worktree. Keep draft worktree outputs distinct and never deploy them. Before a release, explicitly review all configured downloads/snippets/theme sources, content, links and redirects; move reviewed files into the publishing source, run `check --all-links`, build successfully, and publish only that intended output. This is an author workflow, not access control or a guarantee against a mistaken config, already deployed content or a public Git repository.

All 144 existing tests passed. Repacked archive is byte-identical to the original (119 members). No product code, dependency, default, version or public guide change. A page-only opt-in flag does not resolve the asset boundary. Revisit only with an explicit, useful publication ownership model and actual adopter demand, not to mimic another generator.

## Replay

Pack the exact revision, install the tarball in a disposable project, and run:

```sh
node benchmark/draft-exclusion/probe.mjs /path/to/node_modules/lume-docs/src/cli.js
```

The probe uses temporary authored sources and loopback HTTP only. No browser, deployment, indexing or performance claim. The package is unchanged because all added files are in this removable benchmark folder.
