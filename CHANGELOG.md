# Changelog

## Latest release: 0.45.0

- First npm release: install with `npm install -D lume-docs`.
- The optional HTTP redirect export recipe now works when Lume Docs is installed through a symlink (pnpm or `npm link`); before, it printed nothing and exited without an error.
- The npm package no longer includes the design history (`docs/design`); it stays in the repository and the shipped reference links to it on GitHub.
- Plain `.markdown` files work alongside `.md` with the same parser, routes and checked links. Existing filenames and relative links need no rewrite.

## Changes by version

[Read the release notes](content/release-notes.md) for changes by version and any upgrade steps. That's the copy used on the documentation site.

[Release evidence](evidence/releases/README.md) records what was tested, why a decision was made and what remains open. Versions before 0.45.0 were development milestones and were never published to npm.
