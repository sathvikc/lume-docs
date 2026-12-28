# Prepare a 0.x development milestone

1. Pick a patch for a compatible fix or a minor for a feature. Stay below 1.0. Use `npm version 0.x.y --no-git-tag-version` when the package changed; don't bump for a test or repo-only edit.
2. Add a short user-facing entry to [release notes](../content/release-notes.md). Put tradeoffs, raw results and rejected options in [release evidence](../evidence/releases/README.md).
3. Run `npm ci`, `npx playwright install chromium`, `npm run validate` and `npm run coverage:strict`. Record the actual results. The same gate applies to all branches: 100% statements, functions and lines, at least 99% branches, and no regression in the verified baseline or per-file uncovered branch counts.
4. Check the packed file list, install the archive in a fresh directory and record its checksum and size. If there is a visible change, keep a small screenshot or recording with version evidence.
5. Verify the branch tip and get independent review. Push only the authorized branch. The maintainer can add a development tag to an independently verified revision after checking that the tag doesn't already exist. Do not tag a milestone with an unmet release gate.
6. A tag doesn't publish anything. For a public release, the maintainer first reviews the exact commit and makes sure the coverage gate is green; then they choose what moves to main and what gets published. This repo has no workflow that publishes or deploys on a tag.
