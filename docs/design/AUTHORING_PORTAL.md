# Should Lume Docs have an editor?

Research: 24 December 2026, against [Lume Docs 0.22.0](https://github.com/sathvikc/lume-docs/tree/62d33677092561d0c9809a10ff3ae816db6027c7). This is a proposal, not a feature.

## Decision

Not a WordPress clone. Let developers keep editing ordinary files, and make a browser editor an optional companion if people actually struggle to author those files.

Start with existing pages: find a page, edit Markdown, see the real site, check the changes and explicitly apply or export them. Keep setup simple. Do not add an admin server, database, authentication, editor JavaScript or hosting dependency to the generator or its public sites. A developer who never opens the editor should notice nothing.

Try existing Git editors on a disposable, nonpublishing project before building a remote CMS. Build our own local editor only if an existing tool fails the source-preservation and preview tests below.

## What works today

| Task | Lume Docs today |
| --- | --- |
| Start a site | CLI init, config and Markdown files |
| Find source | inspect inventories files; pageLinks can link readers to the contribution branch |
| Validate an edit | check validates the site without writing output |
| Preview | preview serves local static output; --watch rebuilds edited sources and keeps last good output if a build fails |
| Content | Markdown/GFM, optional YAML frontmatter, opt-in callouts and local supported assets |
| Navigation and old releases | Explicit navigation, separate source collections and routes; imported snapshots can be pinned |
| Branding | Theme options, CSS and trusted JavaScript config |
| Publishing | Output directory; deployment belongs to the project |

See [writing](../../content/guide/writing.md), [preview](../../content/guide/preview.md), [versions](../../content/guide/versions.md), [theme](../../content/guide/theme.md) and [security](../../content/reference/security.md). The [CLI](https://github.com/sathvikc/lume-docs/blob/62d33677092561d0c9809a10ff3ae816db6027c7/src/cli.js) uses a loopback, GET/HEAD-only preview server; the [watcher](https://github.com/sathvikc/lume-docs/blob/62d33677092561d0c9809a10ff3ae816db6027c7/src/watch-preview.js) serializes builds and requires restart for config changes. Neither is an editor, draft store or authentication server.

There is no built-in draft workflow. With frontmatter enabled, draft values other than false are rejected. noindex is not access control: old public documentation may still be downloaded and linked to. Native MDX, RST and AsciiDoc are not supported. See the [format research](COMPATIBILITY.md).

## What to borrow from existing tools

These are documented capabilities, not results from installing or testing these products together with Lume Docs.

| Tool | What is worth borrowing | Where it differs from our goal |
| --- | --- | --- |
| GitHub web editor | Source editing, Markdown preview, explicit commit or branch | Preview is not the rendered Lume site; account and write permission required |
| Decap CMS | Git-backed file and media collections; optional editorial draft/review/ready workflow | [MIT admin application](https://github.com/decaporg/decap-cms/blob/main/LICENSE), but remote backend needs configured auth; default save writes to configured branch; GitHub editorial mode uses PRs; local proxy has no authentication |
| Pages CMS | Simple file/content configuration, source mode, media and branch-specific settings | [MIT self-hostable core](https://pagescms.org/) and hosted service; every save is a commit; default schema can drop unconfigured fields; granular hosted roles are paid |
| Keystatic | Local filesystem mode without a hosted service; optional GitHub/cloud access; typed content fields | [MIT](https://github.com/Thinkmill/keystatic/blob/main/LICENSE); requires integration with a supported application; documented rich document formats include Markdoc/MDX; real-site preview is an integration |
| TinaCMS / TinaDocs | Visual site preview and a docs-oriented author experience; branch review and structured editing | [Apache-2.0 core](https://github.com/tinacms/tinacms/blob/main/LICENSE); data layer uses a database/index and GraphQL; remote auth or managed service; some editorial features are paid |
| WordPress | Familiar page list, search, drafts, revisions, media and distinct author/editor roles | A broader CMS with a database, themes, plugins and server-side permissions. Useful interaction patterns, not our architecture |
| Docusaurus / Starlight | File-based authoring, versioned docs (Docusaurus), edit links and contextual configuration | Existing author workflows remain file/project based, not a reason to require an admin app |

Primary references:

- [GitHub editing files](https://docs.github.com/en/repositories/working-with-files/managing-files/editing-files) and [protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).
- Decap: [intro](https://decapcms.org/docs/intro/), [configuration](https://decapcms.org/docs/configuration-options/), [editorial workflow](https://decapcms.org/docs/editorial-workflows/), [GitHub backend](https://decapcms.org/docs/github-backend/), [deploy preview links](https://decapcms.org/docs/deploy-preview-links/), [local backend](https://decapcms.org/docs/decap-proxy/). The local Git option may commit changes beyond those made by the CMS. Never point an evaluation at the developer's ordinary working checkout.
- Pages CMS: [how it works](https://pagescms.org/docs/how-it-works/), [quick start](https://pagescms.org/docs/quick-start/), [rich text](https://pagescms.org/docs/configuration/fields/rich-text/), [media](https://pagescms.org/docs/configuration/media/), [roles](https://pagescms.org/docs/guides/roles/), [self-hosting](https://pagescms.org/docs/self-hosting/node/). The self-hosted service needs a GitHub App and state database.
- Keystatic: [local mode](https://keystatic.com/docs/local-mode), [formats](https://keystatic.com/docs/format-options), [GitHub mode](https://keystatic.com/docs/github-mode), [cloud](https://keystatic.com/docs/cloud), [preview recipe](https://keystatic.com/docs/recipes/real-time-previews).
- Tina: [FAQ](https://tina.io/docs/faq), [editorial workflow](https://tina.io/docs/tinacloud/editorial-workflow), [drafts](https://tina.io/docs/drafts/overview), [TinaDocs](https://tina.io/tinadocs). A draft field requires application-side handling; it cannot make a Lume page private.
- WordPress: [posts screen](https://wordpress.org/documentation/article/posts-screen/), [revisions](https://wordpress.org/documentation/article/revisions/), [preview](https://wordpress.org/documentation/article/how-to-use-the-preview-function/), [roles](https://wordpress.org/documentation/article/roles-and-capabilities/).
- [Docusaurus authoring](https://docusaurus.io/docs/create-doc), [versioning](https://docusaurus.io/docs/versioning), [Starlight pages](https://starlight.astro.build/guides/pages/).

A rich editor is not necessarily a better editor. Pages CMS explicitly documents removing unspecified fields on save. That could destroy a homepage's structured fields or author-specific metadata. Its [`settings.content.merge` setting](https://pagescms.org/docs/configuration/settings/) may preserve unmapped keys, but must pass the same round-trip tests. Markdown widgets may also reserialize tables, code fences or alerts. Test exact round trips; do not infer compatibility from a Markdown checkbox. Git commits, PRs and preview deployment links are not privacy guarantees either.

## First useful editor

A separate optional local process. It gets its page list and routes from a validated project; it does not invent its own Markdown renderer, route rules, search index or theme implementation. Leave navigation, theme and version configuration in developer-owned source initially. A page search/filter is an editor feature, distinct from the public site's search.

The first screen can be a page list, with collection and status, and an editor with Preview, Save draft, Apply and Export patch. Show a changed-file count and last valid preview, not a complex dashboard. Start with a plain text Markdown editor, keyboard navigation and an actual-site preview. Metadata forms are later enhancements only where byte-preserving changes have been proven.

A concrete flow:

1. Select the current collection and its existing Writing guide. See source path, title, route and editing status.
2. Type a paragraph or correct a link. Changes remain in an editor buffer. Save draft means private local scratch storage, not a write to a publishable source directory.
3. Run the existing checker and build on an isolated draft snapshot. Preview the actual generated page, including theme and navigation. If a link is broken, display the diagnostic and mark the old preview as stale; never imply the failed change rendered successfully.
4. Review a source diff. Apply the selected change only with an enforceable concurrent-write guard; otherwise export a patch to hand to another maintainer. No commit, push or deployment.
5. Undo an uncommitted draft locally. Undo an applied change only under the same concurrent-write guard and if the recorded resulting bytes still match; otherwise show a conflict or export a reverse patch. Keep a bounded, private recovery record. Reverting a published revision remains a new reviewed Git change.

This also handles the [project's own config](https://github.com/sathvikc/lume-docs/blob/62d33677092561d0c9809a10ff3ae816db6027c7/lume.config.mjs): its homepage metadata, explicit navigation, custom CSS and trusted counter demo must survive ordinary text editing. The editor does not rewrite its JavaScript. Adding a page may need a navigation change; explain that instead of silently editing config. Older imported Lume.js versions remain read-only.

## Files, drafts and trust

The editor is an authoring convenience, not a new content format. For each selected page record project identity, allowed collection, relative source path, validated route, starting revision (Git commit if available), original bytes/hash, and current draft bytes. Keep draft and recovery files outside all live source, output, search, static asset and download roots. Do not add hidden Markdown into the published tree. Existing unknown frontmatter, line endings, BOM and untouched bytes stay as they were.

Use a separate authorized scratch snapshot containing only approved content, assets and owner-trusted config/dependencies needed for a build. No unrelated worktree changes, stash/reset/checkout, or copying private files. Build to a separate owned output with the real base path. Each validation/build result carries its draft generation: a slow earlier build cannot replace the current status. Config is executable; only run an explicitly trusted, unchanged config in a separate build process, without editor credentials. An untrusted repository or changed config must not be executed as part of opening or editing a page. A separate process alone is not an OS sandbox.

For Apply, show the diff and serialize companion clients. Check the starting hash immediately before an atomic per-file replace under an enforceable compare-and-swap or cooperative lock shared by all writers. Hash check plus rename alone is not compare-and-swap: another editor can change the file between them. When that guard cannot be enforced, offer export-only patches rather than writing to a shared checkout. First release supports one existing file per apply; no claim of a multi-file atomic transaction. Multi-file creation/upload/rename and undo need an explicit recovery protocol or export-only patch before they can be safe. Never silently overwrite concurrent edits, add unrelated files, rewrite a pinned historical collection or delete an unused asset.

Local access is not automatically safe:

- A separate editor origin/port must bind only to loopback. An explicit authenticated local session, exact Host and Origin checks, CSRF protection, no permissive CORS, no mutation over GET, and bounded requests are required. Keep session tokens out of URLs/logs. The existing read-only preview does not become an admin API.
- Resolve opaque page IDs against the approved file inventory on the server. Check normalized paths, allowed extensions, parent directories and symlinks at every write; reject traversal and files outside the approved roots, including .git, CI config, secrets and dependency folders. No arbitrary shell or config editor. This does not defend against another malicious same-user process on the host.
- Keep preview separate from author credentials: a distinct read-only, session-protected origin for draft HTML and assets, never the live output server. Use genuinely segregated hostnames and host-only cookie scopes with independent credentials; a different port alone cannot isolate cookies ([RFC 6265, section 8.5](https://datatracker.ietf.org/doc/html/rfc6265#section-8.5)). Never forward the editor credential to preview or the preview credential to the editor. Do not expose private drafts through the ordinary unauthenticated CLI preview. Author text is untrusted input. Render only supported sanitized formats; no remote embeds or arbitrary MDX/scripts. Require a future restricted draft-build mode that omits trusted demos; until then, refuse that untrusted preview rather than execute them. Show the limitation rather than silently claim exact interactive equivalence. A developer who explicitly trusts a demo can use isolated normal CLI preview.
- Start with no uploads (link to existing approved assets). A later asset picker/upload needs file type signatures, safe names, path validation, size limits, no automatic overwrite/orphan deletion and previews outside publish paths. No executable HTML/SVG uploads.
- Bound session draft storage and build time; expose clear limits and errors. Larger existing files should remain readable, or require an explicit larger local limit. These are companion safeguards, not new restrictions on the generator.

See [OWASP CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) for browser request protections.

## When a team needs the remote option

Prefer a proven Git editor first. A GitHub App or OAuth-backed service has authentication, token renewal, repository permissions, maintenance and support costs that a local editor avoids. GitHub permissions are repository-level, not a substitute for server-side path restrictions. Do not add a managed service to the core.

If a distinct Lume service becomes necessary, give authors access only to approved mutable paths on isolated draft branches/snapshots, reviewers a separate review capability and publishers a separately authorized manual release. HTTPS, secure sessions, CSRF checks, branch/commit checks and audit history are mandatory. An immutable, reviewed commit is the input to publishing, not a live draft buffer. Keep private previews authenticated, including assets, indexes and downloads; a public preview URL or noindex is insufficient.

The service must never auto-commit to a branch that triggers publication, auto-merge, activate Actions, or deploy. Git branch protection can help but administrators may bypass it. External hosting remains separately configured and authorized. For remote builds isolate each untrusted contribution at the OS/container level, block network and credentials, pin dependencies and reject arbitrary config/plugin changes. Do not run a contributor's code with a deployment secret.

Later consider structured navigation edits, brand/theme controls for known safe options and media management. Do not promise arbitrary plugins, theme/code editing, a general page builder, scheduling, comments, a database or multi-format WYSIWYG. A converter could expose its review report; it must not turn foreign executable content into trusted editor input.

## Evidence needed before implementation and release

| Stage | Gate |
| --- | --- |
| 0. Test the need | On disposable fixtures, compare GitHub editing + watched CLI preview and one Git editor using the same three tasks: edit text, fix a broken link, restore a revision. Check source bytes before/after. Use two independently shaped docs sites and real author feedback; record steps, time and mistakes. Do not connect a production repo or credentials just for research. |
| 1. Local source editor | Existing-page edit, draft, check/build/preview, explicit Apply/export and undo/recovery pass on own site and Lume SSR docs; no account or new generator dependency. Test keyboard, narrow screens, actual browsers and both root/subpath previews. |
| 2. Preservation and safety | Retest the existing site, pinned historical Lume.js corpus, homepage fields, fences, alerts, unknown metadata, line endings and links. Unchanged output stays byte-identical. Historical edits, stale writes, traversal/symlinks, unauthenticated requests, mismatched Host/Origin, CSRF, oversized input, invalid builds and draft leaks must fail safely. Deterministically pause an Apply between hash check and replace, attempt an external edit, and prove it is not overwritten (or that Apply was disabled without the guard). In real browsers verify both directions of cookie isolation and credential rejection, including asset requests and wrong-scope tokens. Verify scratch content never appears in ordinary public output, search, sitemap, assets or downloads. |
| 3. Expanded editing | Creation/media/rename only after link preservation, explicit diff, crash recovery and no partial apply are demonstrated. Test a second independent site before generalizing its schema. |
| 4. Remote editor | Only after repeat team demand that the local/Git options cannot satisfy. Demonstrate permission boundaries, private previews, conflicts, revocation, no automatic publishing and operating ownership before production. |

The CLI alone has no added service cost. A local companion adds an opt-in process, UI, security and cross-platform maintenance; a third-party remote editor adds provider/setup costs; a custom remote service adds ongoing authentication, availability, isolated builds and incident response. Favor the simpler stage until evidence says otherwise.

No editor, browser test, third-party integration, new format, core dependency or version change is delivered by this study.
