# Convert reviewed AsciiDoc pages to ordinary Markdown

## Decision

Keep Markdown/GFM as Lume Docs' built-in format. A separate author-side conversion is useful for selected real AsciiDoc pages, but no native parser, extension execution, arbitrary HTML or new dependency is justified. The earlier [reStructuredText study](../../docs/design/ADOPTERS.md#0220-a-real-restructuredtext-migration-without-executing-sphinx) already established a bounded external-reader path.

The current official Asciidoctor.js 4.4.0 converts known reviewed sources to an intermediate HTML fragment in [SECURE mode](https://docs.asciidoctor.org/asciidoctor/latest/safe-modes/). Pandoc 3.1.11.1 has no AsciiDoc reader; its [sandboxed HTML reader and GFM writer](https://pandoc.org/MANUAL.html) do the second step. The older Asciidoctor.js 3.0.4 package refused DocBook5 output in this environment; the proof does not rely on that converter. Only the current renderer, Pandoc and lxml are used by this author-side study, never the built site.

SECURE is **not a sanitizer**. A controlled local-file and loopback-URL include test made zero server requests and emitted neither sentinel's contents, but retained both paths/references and the raw script example in the intermediate HTML. Filesystem reads were not traced. Do not publish or open that raw HTML in a browser, enable includes/extensions, or feed arbitrary uploads to the converter. The included probe admits only exact reviewed source blobs, refuses unknown inputs, uses bounded input/output and subprocess timeouts, and never runs upstream build configuration. This is not a general security or adversarial-resource-exhaustion guarantee.

## Pinned Camel input

All selected material comes from [Apache Camel at 1dbdef6e](https://github.com/apache/camel/tree/1dbdef6e47b9c8657ea03fbccb47c9f633467fe6), including the [Apache 2.0 license](https://github.com/apache/camel/blob/1dbdef6e47b9c8657ea03fbccb47c9f633467fe6/LICENSE.txt) and [NOTICE](https://github.com/apache/camel/blob/1dbdef6e47b9c8657ea03fbccb47c9f633467fe6/NOTICE.txt). Exact Git blob IDs are checked in the probe and [results.json](results.json); no upstream prose, code, image or screenshot is committed.

| Actual source | Evidence preserved or limitation |
| --- | --- |
| [Architecture](https://github.com/apache/camel/blob/1dbdef6e47b9c8657ea03fbccb47c9f633467fe6/docs/user-manual/modules/ROOT/pages/architecture.adoc) | One original section ID, three source blocks, original pinned PNG; known Antora tabs deliberately become three labeled Java/XML/YAML examples. |
| [Bean Injection](https://github.com/apache/camel/blob/1dbdef6e47b9c8657ea03fbccb47c9f633467fe6/docs/user-manual/modules/ROOT/pages/bean-injection.adoc) | Three section IDs, four source blocks. |
| [Bean Integration](https://github.com/apache/camel/blob/1dbdef6e47b9c8657ea03fbccb47c9f633467fe6/docs/user-manual/modules/ROOT/pages/bean-integration.adoc) | Four section IDs, eight source blocks, eighteen data/header cells, two Tips and one Note, three actual cross-links to Bean Injection. |
| [Bean Binding](https://github.com/apache/camel/blob/1dbdef6e47b9c8657ea03fbccb47c9f633467fe6/docs/user-manual/modules/ROOT/pages/bean-binding.adoc) | Refused, not partially converted: unreviewed Antora tabs at line 282. |
| [File Component](https://github.com/apache/camel/blob/1dbdef6e47b9c8657ea03fbccb47c9f633467fe6/components/camel-file/src/main/docs/file-component.adoc) | Refused, not partially converted: generated option/header includes at lines 75–77, plus tabs. |

## What had to be adapted

The direct installed Lume check refuses the original AsciiDoc suffix. A naive HTML-to-GFM conversion without the presentation wrappers still produces **40 broken or unsafe URL diagnostics at each base**: Asciidoctor's standalone xrefs become relative HTML paths or Antora-specific pseudo-schemes. Pandoc also turns the three admonitions into tables, selects the presentation class `highlight` rather than the source code language, and does not retain the old heading IDs in GFM.

For these three pinned outputs only:

1. Map the three in-scope xref occurrences to the actual local Markdown page. Omitted manual pages link to exact pinned source paths; component pseudo-schemes are explicitly mapped to known official component URLs. No guessing or unresolved includes.
2. Preserve the source fence languages and exact code. The three known tab labels become ordinary bold labels followed by their respective code blocks. Three admonitions become ordinary labeled blockquotes, not icon tables. Table style/width settings and interactive tabs do not transfer.
3. Give the real architecture PNG useful alt text and a full-size link. Copy its exact bytes and the license/NOTICE. Preserve the eight native Asciidoctor section IDs through checked `headingAliases` at their new Markdown routes. The old Antora .html file URLs still require host redirects; no actual Antora rendering or deployment is inferred.

The 15 distinct omitted manual target names were checked in the pinned GitHub directory listing; the seven explicitly mapped official next-component URLs returned HTTP 200 to independent HEAD requests. The original spring-boot-examples link is left as authored and was not checked. These network checks are separate from the converter and browser proof; current upstream pages can change.

## Observed installed-package results

Three reading pages at / and /manual/: complete adapted visible article text matches the native-derived reference ignoring whitespace only; all 15 code texts and language labels match the actual source fences (excluding the final renderer-added line break), all eight native section IDs and new canonical headings exist, all 18 real table cells and all three note labels/text remain. All 51 output link occurrences match the explicit mappings (10 local links including the three cross-references, PNG and six license/NOTICE links). The pinned source asset and license bytes match; eleven generated files per base repeat byte-for-byte.

Actual sandboxed Chrome for Testing headless shell 156.0.8078.4 with Playwright 1.64.1, root/subpath, 320/1280 CSS px, JS off/on: 24 page reads without document overflow, 64 native old heading bookmark navigations verified against the corresponding canonical headings, 24 keyboard-activated cross-links, eight loaded architecture images, eight keyboard-activated full-size image links, 24 asset GET/HEAD pairs and no outside browser requests or page errors. The mobile image is small inline (native width 884px), and original table width hints and code-box presentation are not preserved; readers can open the PNG. No physical-device, screen-reader, visual parity, general safe conversion or full Antora compatibility claim.

Seven synthetic unknown inputs (includes, raw script, remote image, conditional, docinfo and diagram extension) and the two actual unsupported pages were refused before conversion; the independently controlled SECURE-mode test establishes the limits above. No active HTML from the intermediate input is published. The recipe does not recognize general AsciiDoc syntax or provide a safe upload service.

## Replay

Use the approved **Lume Docs 0.38.1** installed into a disposable consumer, Node 24, Python 3.12 and lxml 6.1.1, Pandoc 3.1.11.1. Install the external renderer and browser driver **only in a separate tools directory**:

```sh
npm install --ignore-scripts @asciidoctor/core@4.4.0 playwright-core@1.64.1
```

Get the eight exact pinned files (five .adoc documents, one image, license and notice) into a new source-only folder. Use the original basenames. The PNG is at [this exact source path](https://github.com/apache/camel/blob/1dbdef6e47b9c8657ea03fbccb47c9f633467fe6/docs/user-manual/modules/ROOT/images/images/camel-architecture.png). The probe verifies Git blob hashes. Do not install/run Camel, Antora, source configuration or extensions.

```sh
python benchmark/asciidoc-migration/verify.py \
  /path/to/pinned-files /path/to/consumer/node_modules/lume-docs/src/cli.js \
  /path/to/new-proof-directory /path/to/tools/node_modules/@asciidoctor/core/src/index.js >results.json

node benchmark/asciidoc-migration/browser.mjs \
  /path/to/consumer/node_modules/lume-docs/src/cli.js /path/to/proof-directory results.json \
  /path/to/tools/node_modules/playwright-core/index.mjs /path/to/chrome-headless-shell >browser.json
```

The Chrome archive SHA256 is `c3e50596aef52c58f8fda3c6b3411c33d34c88b177b3ed1c2243359fd3b8ba20`. The probe writes the intermediate reference and converted files in the new disposable directory; only its checked Markdown/raster/text output is built and opened. Screenshots are local for review, not shipped assets. The author must review source/renderer changes, all mappings and the resulting pages before publishing any other corpus.

[Results](results.json) · [Actual browser receipt](browser.json) · [External target check](external-checks.json)

## Regression checks

The final packed/install comparison differs from approved 0.38.1 only in the migration guide, detailed reference and two design records; the runtime and package metadata are byte-identical. Both installed conversion/browser receipts reproduce the committed JSON exactly. All 456 generated files per mount match the prior installed build of the existing pinned 403-page, ten-version Lume.js corpus at / and /lume-js/ (three declared historical warnings remain). All 118 tests and both self-site check/build mounts passed (17 pages, three assets). No new package dependency, API, version or default behavior.

The useful second-stage command for an already reviewed/adapted HTML fragment is:

```sh
pandoc --sandbox --fail-if-warnings -f html-native_divs-native_spans -t gfm-raw_html --wrap=none < reviewed.html > converted.md
```

This is not a substitute for the explicit link, code, note, tab and anchor review above. The source-specific harness limits selected source/asset reads to 2 MiB, each renderer input to 128 KiB and output to 2 MiB, and subprocesses to 30 seconds. These are reproducibility bounds for the trusted fixtures, not an arbitrary-input CPU/memory sandbox.
