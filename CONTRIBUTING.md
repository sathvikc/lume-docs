# Contributing

Run `npm ci`, then `npm test` to get started. For browser and coverage checks, install Chromium with `npx playwright install chromium`.

- Start with [AGENTS.md](AGENTS.md) and the [current decisions](docs/design/DECISIONS.md).
- For bugs, show what failed, add a regression and check related cases. Keep the existing public behavior unless the change needs it.
- For changes that affect readers, check a normal page, a narrow viewport and keyboard navigation. Test JS off when the feature is meant to work without it.
- Run `npm run validate` before pushing. Run `npm run coverage:strict` after coverage to confirm the same release gate on any branch. Keep 100% statements, functions and lines, at least 99% branches overall, and no regression from the verified baseline.
- Follow the [release checklist](.github/RELEASE_CHECKLIST.md) for a milestone or a release. No PR, tag or release is created by these commands.

## Try an unreleased checkout

To use your changes in another project before they are on npm, pack the checkout and install the tarball there (not inside this repository):

```sh
npm ci
tarball="$PWD/$(npm pack --silent)"
cd ~/my-package-docs
npm install -D "$tarball"
npx lume-docs build
```
