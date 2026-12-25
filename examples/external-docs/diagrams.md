# Static diagrams with one source

## Why this is useful

[Docusaurus Mermaid](https://docusaurus.io/docs/markdown-features/diagrams), [Sphinx Graphviz](https://www.sphinx-doc.org/en/master/usage/extensions/graphviz.html) and [Mermaid's strict mode](https://mermaid.js.org/config/usage.html) have different rendering and interaction contracts. Lume Docs does not interpret diagram fences. Rather than add a second renderer or raw SVG, use the existing [linked source and local images](../../content/guide/writing.md#keep-diagrams-in-sync). Graphviz's documented [PNG output](https://graphviz.org/docs/outputs/png/) works entirely at author time. Mermaid export was not tested here.

This solves two practical problems without runtime code: diagram source and the displayed code block come from one file, and a small-screen reader can open the original image rather than trying to decipher a scaled-down figure. A short alt text, adjacent explanation and original source remain available. This is not interactive graph navigation or a general accessibility guarantee.

## Actual source pins

- [Shaka Packager design](https://github.com/shaka-project/shaka-packager/blob/8dbaa5a582240ffabf7b9f23d5ec4b1339b74882/docs/source/design.rst), blob `6b952e569bf93d55af33b3f4b5cbdc556f7a0bae`; [BSD-style Google/Chromium license and addendum](https://github.com/shaka-project/shaka-packager/blob/8dbaa5a582240ffabf7b9f23d5ec4b1339b74882/LICENSE), blob `42402fc81ba06119a4a062d550c409bf95dd86cf`. First Graphviz architecture block and fifth teletext pipeline block, removing RST indentation and surrounding blank lines only.
- [OpenShift installer asset generation](https://github.com/openshift/installer/blob/3f7e33ae40292dcb502151784808e9a6d6945c53/docs/design/assetgeneration.md), blob `24a4587ab43ad62739946939b09f24550bad2e96`; [Apache 2.0 license](https://github.com/openshift/installer/blob/3f7e33ae40292dcb502151784808e9a6d6945c53/LICENSE), blob `01e141147fcf9c82f25623690dff0ffaeea66d99`; [CoreOS NOTICE](https://github.com/openshift/installer/blob/3f7e33ae40292dcb502151784808e9a6d6945c53/NOTICE), blob `571695f5f26fa87c0ae6156e480b7bbfbe305d74`. One exact DOT fenced dependency example.

Only the three audited drawing blocks are rendered; licenses, the OpenShift NOTICE and source attribution are written to the disposable consumer, not copied into this repository. Their explanations are author-written. The RTL run uses English content with explicit RTL direction as a stress case, not a translation.

| Real diagram | Nodes | Edges | Original PNG pixels |
| --- | ---: | ---: | ---: |
| Shaka architecture | 16 | 17 | 1000 × 1834 |
| Shaka teletext | 8 | 11 (including two pairs with different labels) | 952 × 1102 |
| Installer dependency example | 6 | 6 | 412 × 376 |

The source-derived expected endpoint multisets are fixed in the verifier, and Graphviz's plain layout agrees. This checks declared topology, not pixel recognition or all semantic arrow styles. The three selected inputs contain no external file/image references, hyperlinks or executable directives. Graphviz can load local files through attributes such as [image](https://graphviz.org/docs/attrs/image/); use maintained versions for your trusted author environment, never this as an untrusted-input service.

## Replay

Use exact Lume Docs 0.33.1 installed in a new disposable consumer. Download the five pinned files into a separate folder as `shaka.rst`, `shaka-LICENSE`, `openshift.md`, `openshift-LICENSE`, `openshift-NOTICE`. Python 3.12 and local Graphviz `dot -V` 2.42.4 were used for this measurement (binary SHA256 `ce7aacafe81c76281b4ba22020b09fd1906b5b286d89f8acd5cc9d3725ece2ba`); renderer/font differences can change image pixels and layout. This historical test pin is not a recommendation to install an old release.

```sh
python examples/external-docs/verify-diagrams.py /path/to/pinned-source /path/to/new-consumer
node examples/external-docs/verify-diagrams-browser.mjs /path/to/new-consumer /path/to/chrome /path/to/playwright/index.mjs
```

The browser step uses sandboxed Chrome for Testing headless shell 156.0.8078.4, archive SHA256 `c3e50596aef52c58f8fda3c6b3411c33d34c88b177b3ed1c2243359fd3b8ba20`, Playwright 1.64.1 and Poppler's `pdftotext`/`pdfimages`.

## Observed results

- All three real diagrams render deterministically in this environment. Installed baseline shows literal fences without images. In the recipe, all six reading pages preserve exact source from linked DOT files, meaningful alt/explanations and the PNG asset bytes. Root and subpath each produce 31 files byte-identical after repeated builds.
- A controlled extra dependency edge changes the single DOT source and automatically updates the literal snippet, while the existing PNG is unchanged. An explicit author-side regeneration comparison detects staleness and regenerates the image. Lume Docs itself does not detect this. The test restores the original input/output exactly; authors must also review text alternatives when changing graphs. For a CI check, rerender to a temporary file using the same tool/fonts/options and compare against the committed PNG.
- Real Chromium: 16 no-JS reading contexts, 48 page reads at 320/1280px, light/dark and two deployments/directions; no page horizontal overflow. At 320px all three images fit to 288px wide. The 1000px architecture and 952px teletext diagrams are reduced to 29% and 30% of their source widths. All 12 keyboard-activated full-size links opened the correct original-resolution image; 12 blocked-image page checks retain alt and code. All 52 HTTP GET/HEAD pairs have expected status/MIME, exact GET bodies and empty HEAD bodies.
- Four actual A4 architecture PDFs initially have a title-only first page and a tall image split across pages 2–3, four pages in total. With the [optional, scoped print CSS](../../content/guide/theme.md#print-a-documentation-page), the image appears once on the first page and all four PDFs are three pages; the source and text remain. The four desktop dark-mode screen screenshot hashes match before/after. The first default and corrected root LTR pages were raster-inspected; the result is scoped to these A4 Chromium cases, not all paper sizes or accessible PDFs.

No plugin, runtime dependency, SVG execution, version change or network access for the published diagram. The reader can leave JavaScript off.
