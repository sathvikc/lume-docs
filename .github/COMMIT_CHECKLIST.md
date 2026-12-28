# Before you commit

- Put one change in each commit. Include its tests, types and user docs when they change.
- Use `fix(scope): short description`, `feat(scope): …`, or another Conventional Commit type. Explain why in the body if it isn't obvious.
- When fixing a bug, make the new test fail on the old code. Add nearby cases that could fail for the same reason.
- Run `npm run validate` before pushing. Put screenshots, commands and benchmark results in the version's [evidence](../evidence/releases/README.md), not the published docs.
- See [AGENTS.md](../AGENTS.md) for the full process.
