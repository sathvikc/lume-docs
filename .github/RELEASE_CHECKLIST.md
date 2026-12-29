# Prepare a 0.x development milestone

1. Pick a patch for a compatible fix or a minor for a feature. Stay below 1.0. Use `npm version 0.x.y --no-git-tag-version` when the package changed; don't bump for a test or repo-only edit.
2. Add a short user-facing entry to [release notes](../content/release-notes.md). Put tradeoffs, raw results and rejected options in [release evidence](../evidence/releases/README.md).
3. Run `npm ci`, `npx playwright install chromium`, `npm run validate` and `npm run coverage:strict`. Record the actual results. The same gate applies to all branches: 100% statements, functions and lines, at least 99% branches, and no regression in the verified baseline or per-file uncovered branch counts.
4. Check the packed file list, install the archive in a fresh directory and record its checksum and size. If there is a visible change, keep a small screenshot or recording with version evidence.
5. Verify the branch tip and get independent review. Push only the authorized branch. The maintainer can add a development tag to an independently verified revision after checking that the tag doesn't already exist. Do not tag a milestone with an unmet release gate.
6. A tag doesn't publish anything. For a public release, the maintainer first reviews the exact commit and makes sure the coverage gate is green; then they choose what moves to main and what gets published. A tag alone does not trigger the release-published npm workflow or the manual Pages workflow.

## Local review before any public action

Use Node 24 and its bundled npm to reproduce CI (Node 20 and 22 are also supported by the package). From a clean checkout of the reviewed branch:

```sh
npm ci
npm test
npm run check
npm run build
npm run preview
```

Open the printed preview URL, normally `http://127.0.0.1:4173/`. Try search, the counter demo and the reading navigation. Stop the preview with Ctrl+C. For local request-time rendering instead, run `npm run serve`; the same checked graph is used without writing static output. The API supports an explicit `prerender` list. To preview the same documentation with two routes prerendered, run from the checkout:

```sh
node --input-type=module -e 'import config from "./lume.config.mjs"; import {serve} from "lume-docs"; const site = await serve(config, process.cwd(), {port:4174, prerender:["/", "/reference/"]}); console.log(site.url)'
```

`npm run test:package` verifies the packed CLI and API, including static and request-time output. See the [preview guide](../content/guide/preview.md) for watched preview and the API.

For the release gate, install Chromium and run the complete checks, then inspect the package without publishing:

```sh
npx playwright install chromium
npm run validate
npm run coverage:strict
npm pack --dry-run --ignore-scripts
npm pack --ignore-scripts
```

Record the exact package checksum and compare [version evidence](../evidence/releases/README.md). To inspect the production Pages mount without deploying, use:

```sh
LUME_DOCS_BASE=/lume-docs/ LUME_DOCS_SITE_URL=https://sathvikc.github.io/lume-docs/ npm run check
LUME_DOCS_BASE=/lume-docs/ LUME_DOCS_SITE_URL=https://sathvikc.github.io/lume-docs/ npm run build
LUME_DOCS_BASE=/lume-docs/ LUME_DOCS_SITE_URL=https://sathvikc.github.io/lume-docs/ npm run preview
```

The URL is the expected project mount, not a statement that Pages is live. `npm pack --dry-run` is a package inventory check, not an npm publication attempt.

## Maintainer-only public steps

1. Merge the reviewed revision into `main`. Verify the exact current main SHA has a successful push-triggered CI run. Do not reuse a development tag that points at a different commit; the workflow requires `v<package-version>` to identify current main. Decide a new version if that tag already identifies another commit.
2. Before the first npm release, verify ownership of the intended registry name and configure authorized npm publishing credentials as repository secret `NPM_TOKEN`. No credentials are in this repository. npm may require additional account or registry setup. The workflow expects a token and uses provenance. A token that cannot publish fails the publish step; it does not fall back to any other registry.
3. The maintainer decides whether to publish the GitHub release as a prerelease (`next` on npm) or normal release (`latest`). A tag alone, draft release, branch push or CI success never triggers npm publishing. The published release workflow validates the exact tag, package version and main SHA, reruns the quality gate, retains the exact archive installed by its consumer test and transfers that checksum-verified archive into a separate publishing job. Immediately before publication, the final job reads the live main ref, dereferences the live release tag, checks the current published release state and latest matching CI again. If CI is still pending, wait and rerun all jobs after CI succeeds. Do not rerun only the publishing job: the upload name includes the workflow attempt. If npm already accepted the version, inspect the registry before retrying.
4. For the website, the maintainer enables GitHub Actions as the Pages source in repository Settings and restricts the `github-pages` environment to `main`. Run **Deploy GitHub Pages** manually on `main` after its exact CI run succeeds. The workflow builds using Pages' reported base path and URL, links each page to the deployed commit, and deploys only that artifact. The final deployment job checks current main and latest matching CI again before deploying. There is no automatic Pages deployment on push, tag or release.
5. Keep the reviewed main commit, release tag and CI state stable until the public action finishes. The final checks are point-in-time GitHub API reads, not an atomic lock across GitHub and npm or Pages. If state changes or the API is unavailable, the checks fail closed; do not override them.
6. Verify npm's exact version, dist-tag, archive checksum and provenance, and the actual Pages URL before advertising either. This checklist does not imply that the registry name has been reserved, credentials configured, or the site deployed.
