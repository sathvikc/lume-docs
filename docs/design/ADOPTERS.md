# Real documentation source checks

Checked 24 December 2026. Unlike the earlier synthetic compatibility samples,
these checks fetch actual upstream source at immutable commits and verify the
Git blob SHA before use. No upstream prose or assets are committed here. The
complete authenticated-free reproducible command is
`node examples/external-docs/verify.mjs` from the repository checkout after
`npm ci`; it requires curl and GitHub raw download access. The temporary
source and generated output are removed on exit.

| Actual source | What ran | Result at / and /test/ |
| --- | --- | --- |
| [Starlight](https://github.com/withastro/starlight/tree/4b250bebc7146f03b176b48d500cef94f449d1e0/docs/src/content/docs/reference), MIT [license](https://github.com/withastro/starlight/blob/4b250bebc7146f03b176b48d500cef94f449d1e0/LICENSE) | Frontmatter and Overrides reference (two source pages), titles authored in YAML, descriptions, grouped nav, nested headings, actual code blocks, cross-page links | 2 pages, 62 headings, 20 local/external link destinations adapted |
| [VitePress](https://github.com/vuejs/vitepress/tree/82705dd4c47e349ca05fab497283b5fa618f43b7/docs/en/guide), MIT [license](https://github.com/vuejs/vitepress/blob/82705dd4c47e349ca05fab497283b5fa618f43b7/LICENSE) | Routing and Asset Handling guide (two source pages), descriptions in YAML, title from H1, non-Markdown-suffix links, grouped nav, headings, code | 2 pages, 20 headings, 12 local/external link destinations adapted |

The verifier stores exact paths, Git blob SHAs and license SHAs. It uses an
explicit two-page navigation config and preserves source route names; the
selected entry is the first page in each collection, not an invented homepage.
Only parsed Markdown link/definition destinations are changed: links to
selected local pages map to their directory routes and other relative URLs
map to the upstream public site. This is an **example import adaptation**, not
general-purpose link migration. The core still checks the resulting local
route/fragment graph and does not disable validation for omitted pages.
Outside site links are not independently fetched in this test.

## What is and is not supported

Actual YAML title/description now work without converting the prose or adding
duplicate headings. Metadata from VitePress `outline: deep` and Starlight
`tableOfContents` is ignored, not replicated. Raw embedded HTML remains
sanitized/dropped; VitePress containers remain literal rather than becoming
styled callouts. Code fences remain readable without JS but upstream special
highlight flags and Vue demos are not executable. The test asserts code block
counts, authored titles, description, heading count, expected navigation
routes and both base paths, not screen-pixel parity or full-site migration. Optional browser run with
`LUME_BROWSER_TOOLS=/path/to/tools CHROMIUM=/path/to/chromium node examples/external-docs/verify.mjs`
also passed all four pages at both bases, 320px and 1280px, JavaScript disabled,
with no horizontal page overflow, current navigation link, keyboard skip link,
and no page scripts. Chromium 158; browser tools are separate dev tools.
Links in raw HTML are not adapted. No arbitrary config, MDX or plugin code
is run.

The two different authoring conventions justify opt-in YAML metadata, not a
general parser plugin or complete replica. Add nested navigation and accessible
per-collection search on broader actual page collections next; investigate
safe callouts and explicit public-route mapping when another corpus requires
them. Keep draft content isolated until the generator has a tested production
exclusion and preview contract. Further format adapters and the optional
Git-backed authoring portal remain separate work as described in
[compatibility roadmap](COMPATIBILITY.md).
