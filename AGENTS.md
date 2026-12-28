# AGENTS.md: how to work on Lume Docs

Instructions for every human and coding agent changing this repository. Edit only this file; `CLAUDE.md` imports it.

## What this is

Lume Docs turns ordinary Markdown into portable static HTML, CSS and assets. Optional local `serve` renders the same validated documentation on request. Readers don't need a frontend framework or JavaScript. Optional search, versioning, themes and reviewed demos are explicit choices, not mandatory setup.

Before designing a change, read:

1. [Decision history](docs/design/DECISIONS.md): why the existing contracts work this way. Amend decisions rather than rewriting history.
2. [Blueprint](docs/design/BLUEPRINT.md): original direction and proposed features; this is historical, not a list of implemented features.
3. [Adoption evidence](docs/design/ADOPTERS.md) and [compatibility limits](docs/design/COMPATIBILITY.md): what was actually checked.

## Commands

```sh
npm ci                       # pinned dependencies
npm test                     # Node tests
npm run validate             # tests, coverage, browser, docs and packed consumer
npm run coverage:strict      # release coverage gate, after coverage has run
npm run check                # validate current content without writing output
npm run build                # build the self-hosted site
npm run preview              # open the URL printed in the terminal
npm run preview -- --watch   # watch Markdown and configured assets
npm run serve                # optional local request-time mode
npm pack --ignore-scripts    # test the actual installed package separately
```

Test the self-site at both `/` and `/lume-docs/` (set `LUME_DOCS_BASE` for check, build and preview). Node 20 or later is supported.

## Hard constraints

- Ordinary Markdown and standard static files first. No mandatory frontend framework, hosted service or browser hydration.
- Dogfood Lume SSR at build and request time using its documented render and escaping APIs. Keep the minimal upstream dependency closure and license byte-identical to the pinned artifact; record its version, commit and hashes in `vendor/ssr/provenance.json`. Do not patch or fork vendored modules. Revisit the pin when an authorized release is available; do not substitute the unrelated registry version. Static build and optional serve share the prepared graph, reading layout and shared file emitter; never read source or run author callbacks on request. Optional serve prerender accepts only explicit reading routes and precomputes them once at startup, never from request input. Serve is loopback-only and does not promise authentication, dynamic sources or production hosting.
- Use Lume.js for authored browser UI state, bindings, interactions and lists; keep native HTML/CSS for script-free behavior. Direct browser APIs are appropriate for clipboard, history, URL navigation, focus and development polling, not a second reactive UI engine. Keep the reproducible used-export bundle from exact pinned upstream source and its unchanged license; update provenance and the maintainer-only recipe together; record real upstream limitations rather than patching the vendor.
- Keep unsafe input out of generated output. Sanitize Markdown, check local links and paths, reject unsupported documents, and never execute arbitrary Markdown. Config, CSS and reviewed local demos are trusted author code.
- Preserve public routes, heading bookmarks, version boundaries and original code examples. Do not silently fix historical source or benchmark inputs.
- Validate before replacing only generator-owned output. Never overwrite an unrelated directory or treat local safeguards as an adversarial filesystem sandbox.
- Keep defaults easy and opt-in features explicit. Do not invent new general plugin or renderer APIs before a real use case justifies them.

## Directory map

| Path | Purpose |
| --- | --- |
| `src/` | Generator, CLI, Markdown, validation, output and default theme |
| `content/` | Public user documentation; the actual product site |
| `site/` | Own site theme and reviewed example source |
| `docs/reference/` | Detailed user-facing contracts and edge cases |
| `docs/design/` | Decisions, adoption checks and research history |
| `examples/`, `benchmark/` | Pinned adopter recipes and reproducible evidence |
| `tests/` | Unit and end-to-end static/package behavior |

Generated output, dependencies and downloaded fixtures stay out of commits.

## Writing

- Start with what the reader can do and the smallest working example. Give the command, an expected result and a next step before explaining every option.
- Use plain language, short paragraphs, useful headings and meaningful link text. One paragraph or list item is one line; only break lines for actual structure (such as code or tables).
- One job per guide. Keep the README an overview, not a full reference. Put option contracts and failure cases near the relevant guide or under `docs/reference/`; keep benchmarks and design evidence separate.
- Show the default path first, then optional features. Explain when a feature is a poor fit and do not promise behavior not measured or implemented.
- Keep examples runnable, links checked and navigation complete. Preserve older source/anchors and include the actual script or commands used to reproduce output. Actual screenshots or browser claims require a real browser run, not a mock.
- Update the user documentation with any public behavior change. Write user-visible release notes as a short bullet: what changed, whom it affects, and migration steps if needed. Put internals and detailed measurements in the decision or benchmark record.

## Quality gates

Install Chromium with `npx playwright install chromium`. Run `npm run validate` before pushing. It runs the test suite, checks both site bases, exercises Chromium and installs the actual archive in a fresh project.

- Every branch and release requires 100% statements, functions and lines in every authored JavaScript file, and at least 99% branches overall. Do not regress below the verified branch baseline (2,793 of 2,816, 99.18%) or increase a file’s uncovered branch count. Tighten the recorded limits with real coverage improvements. Do not use artificial exclusions, ignore comments or fake assertions. See [coverage evidence](evidence/maintenance/coverage.md).
- Changing the API? Update the handwritten declaration and test both valid and invalid callers. The packed-package check compiles JS and TS in NodeNext and Bundler modes.
- Fixing a bug? Demonstrate the old failure and cover related inputs. Run the pinned adopter checks for importer or routing changes. Browser tests must run in a real browser; report any missing platform or accessibility checks.

## Commits and releases

Use Conventional Commits (for example, `docs: simplify getting started`). Make one logical change per commit. Describe user impact and the reason; keep tool/model signatures out of commits and code. Record consequential decisions with decision, reasoning, alternatives and tradeoff.

Work only on the authorized development branch. Increment meaningful 0.x milestones according to the maintainer's standing direction; no automatic 1.0.0 and no version bump for routine documentation edits. Do not push to main, open PRs, merge, publish or deploy without explicit approval. Development tags are maintainer-controlled and never trigger a release. See the [release checklist](.github/RELEASE_CHECKLIST.md).
