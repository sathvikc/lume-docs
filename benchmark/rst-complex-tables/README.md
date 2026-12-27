# When RST tables do not fit Markdown

**Decision:** keep these pages in their original renderer unless an author can rewrite and review their structure. The existing [Requests RST study](../../docs/design/ADOPTERS.md#0220-a-real-restructuredtext-migration-without-executing-sphinx) and [Camel AsciiDoc study](../asciidoc-migration/README.md) already establish useful conversion workflows. This check addresses a different failure: a successful conversion can drop real content without a warning.

The input is the actual [Docutils RST Cheat Sheet, pinned at 2cfdc3f](https://github.com/docutils/docutils/blob/2cfdc3fa4004522c20f582f7365e8f774b36d903/docutils/docs/user/rst/cheatsheet.rst), not a synthetic table. The [upstream copying terms](https://github.com/docutils/docutils/blob/2cfdc3fa4004522c20f582f7365e8f774b36d903/docutils/COPYING.rst) describe the public-domain dedication and exceptions; no source prose or rendered HTML is committed. The page has merged table cells, nested blocks, a footnote, citation and a named inline target.

| Actual output | Tables | Cells (th + td) | Row/column spans | Three selected native IDs | Literal `[TABLE]` |
| --- | ---: | ---: | --- | ---: | ---: |
| Docutils 0.23.2 native HTML5 | 5 | 124 | 1 + 1 | 3 | 0 |
| Pandoc 3.1.11.1 → installed Lume Docs 0.44.4, loss control | 2 | 90 | 0 + 0 | 0 | 3 |

Pandoc's strict direct RST→GFM conversion refuses the original source: seven unresolved reference/substitution warnings. Docutils renders the reviewed source without warnings. Passing its native HTML through Pandoc's sandboxed HTML reader to GFM without raw HTML succeeds silently, but replaces three actual tables with placeholders. The [GFM table specification](https://github.github.com/gfm/#tables-extension-) supports inline cell content, not merged cells or nested blocks. This is a format constraint, not a Lume renderer bug.

The installed `check --all-links` rejects the unadapted Markdown for three references (source file, footnote and citation). An intentional loss-only control replaces the source-file URL with the pinned source URL and makes the two dangling references plain text. Check and build then pass at both `/` and `/manual/`, but the table content and IDs remain missing. Passing link checks is not a fidelity check. Do not publish this control. For a real migration, rewrite nested contents as headings, lists and fenced examples, preserve and verify public bookmarks explicitly, or keep the original reviewed RST pages available where their structure matters. Do not turn raw HTML on to bypass this constraint.

## Replay

Install Docutils 0.23.2 and lxml 6.1.1 in a separate Python environment; use Pandoc 3.1.11.1 and the exact installed Lume Docs 0.44.4 package (tar SHA-256 `e04cf8262dc33a93638888b0f2207cfd62c96190b541b01899c0d065cadeb352`). Fetch only the pinned source file above. The probe checks its Git blob, runs the native renderer with includes/raw disabled and ignores upstream project configuration, and uses Pandoc with `--sandbox --fail-if-warnings`; no filters or project builds. It runs in a disposable directory and has per-subprocess time limits. As [Docutils security guidance](https://docutils.sourceforge.io/docs/howto/security.html) explains, these settings are not an arbitrary-input sandbox. Only the exact reviewed source is accepted; no security or compatibility promise for other documents.

```sh
python benchmark/rst-complex-tables/verify.py /path/to/cheatsheet.rst /path/to/consumer/node_modules/lume-docs/src/cli.js
```

[Actual receipt](results.json). Counts come from parsed native and generated HTML, not visual or assistive technology tests. Browser replay was unavailable because this environment's Chromium launcher lacked its executable. No runtime, package, format or version change. No publisher or host was contacted for deployment.

Regression: the receipt replayed exactly with Python 3.12.16 and Node 24.24.0; all 139 tests and both own-site check/build mounts (17 pages, 5 assets each) passed. A fresh package after adding this benchmark has the same tar SHA-256.
