# Contributing

Run `npm ci`, then `npm test` to get started. For browser and coverage checks, install Chromium with `npx playwright install chromium`.

- Start with [AGENTS.md](AGENTS.md) and the [current decisions](docs/design/DECISIONS.md).
- For bugs, show what failed, add a regression and check related cases. Keep the existing public behavior unless the change needs it.
- For changes that affect readers, check a normal page, a narrow viewport and keyboard navigation. Test JS off when the feature is meant to work without it.
- Run `npm run validate` before pushing. To check a proposed main or release revision, also run `npm run coverage:strict`.
- Follow the [release checklist](.github/RELEASE_CHECKLIST.md) for a development milestone. No PR, tag or release is created by these commands.
