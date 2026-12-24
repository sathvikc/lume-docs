# Decisions for 0.1.0

- Lume-SSR 0.1.1: use only the unmodified renderDocument dependency closure (render.js, utils.js, async.js, registration.js), plus license from branch commit db2be5d732a924c6349e543c14c42c86828df419. The original npm tarball SHA256 is e8a6396ec9182a16ff65a89efce345292b08d294ae81093a7b19d4c71907a48b. No modifications. Once an appropriate version is on npm, replace this vendored dependency with the exact registry package. Historical registry 1.0.0 is not this API. No browser copy.
- Use the proven unified/remark/rehype pipeline from the static docs SSR recipe, with GFM and sanitized ASTs. Disable raw HTML and external images. Fail closed on broken/unsafe links. The only trusted raw HTML boundary is sanitized serialization. This is not a sandbox for config or other author code.
- Start with route-derived navigation and first H1 title, path-safe lowercase-insensitive collision checks; stage output before replacing only generator-owned directory. Index names collide rather than silently selecting one. Do not invent a feature ranking or claim compatibility with every existing site.
- Keep source and output separate. Build and check share one validation pipeline. Preview is local loopback only. No deploy automation.
- Defer search, manifest overrides, versioning, plugins, dev watcher and theme customization until real adopter use.

The initial generator uses the upstream renderDocument and escapeHtml helpers directly. The minimal closure excludes JSX, external plugin registration, streaming and optional accessibility diagnostics; the generator's own layouts use escaped template strings. The four upstream modules are byte-identical to the packed artifact, not a fork. No plugin feature is included in this release.

- Build ownership is checked again before replacement, with a per-project lock and backup recovery on conflicts. Preview checks ownership and returns a constant 404 response rather than reading an unverified error file. Finished output is readable by static hosting processes; staging remains private until complete. These are safeguards for cooperative local development, not a security boundary against adversarial filesystem races.

## 0.2.0: adopt real existing documentation

The Lume-SSR documentation uses links to the development branch alongside relative links to files outside the docs corpus. Rewriting the source Markdown would create a second version of the documentation and could alter code blocks. Instead, the optional `githubSource` configuration maps links from explicitly listed source refs to local documents, and delegates explicitly listed excluded files to immutable commit URLs. Unrecognized local destinations still fail validation. The importer copies six pinned files unchanged and records their checksums, and the generator adds a source link to each page. This is a narrow adoption feature, not a generic network fetcher, source plugin API or dependency on GitHub during generation. Omitted external files are not copied; callers verify the allowlist against their checkout. The importer verifies file existence without reading the omitted files.

We kept predictable route-sorted navigation and the existing theme rather than introducing a navigation DSL before real use. Versioned docs collections, custom themes and search remain separate milestones.

The real API reference exposed a mobile layout overflow (60 px at 320 px width), and Axe reported an unreachable horizontally scrollable code block. The theme now wraps long API names while preserving scrollable code, and generated code/table regions accept keyboard focus with a visible outline.
