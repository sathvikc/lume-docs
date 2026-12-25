# Occasional equations without a browser math library

## What the baseline does

VitePress has an [optional MathJax extension](https://vitepress.dev/guide/markdown#math-equations); Docusaurus documents [remark-math and KaTeX](https://docusaurus.io/docs/markdown-features/math-equations). Astro's [Markdown configuration](https://docs.astro.build/en/guides/markdown-content/#markdown-plugins) can use explicit remark and rehype plugins; this is not a claim that Starlight builds them in. These are meaningful choices for math-heavy sites.

Lume Docs 0.33.1 parses ordinary Markdown and GFM, not a TeX syntax extension. Eight exact display formulas from a real JAX guide remain literal dollar-delimited text in the installed baseline. Raw MathML does not survive as a math element. A literal backtick expression and a fenced `math` block preserve the source instead. We do not loosen Markdown's sanitizer or add a second parser merely to support occasional formulas.

## Source and reproducible fixture

The [JAX Jacobian-vector products guide](https://github.com/jax-ml/jax/blob/532b404d77afa5b5748d1d100b61af2b43439488/docs/jacobian-vector-products.md) has blob `afe6152d266f8c308d4b67f90d6f4f303c24a6af`; [Apache 2.0 license](https://github.com/jax-ml/jax/blob/532b404d77afa5b5748d1d100b61af2b43439488/LICENSE) blob `d645695673349e3947e8e5ae42332d0ac3164cd7`. The verifier checks both IDs, uses eight original display expressions plus one original inline expression, and writes the license and attribution in a disposable consumer. The descriptions are author-written approximations of the exact equations, not copied upstream prose. The same expressions are used for a synthetic RTL direction control with English content, not a translation of JAX.

Install exact Lume Docs 0.33.1 in a new disposable consumer. Use Python 3.12 and Matplotlib 3.10.8 in a separate author-side environment, with the non-TeX MathText renderer. Download only the pinned guide and license into a source folder under the names `jacobian-vector-products.md` and `LICENSE`.

```sh
python examples/external-docs/verify-math.py /path/to/jax-fixture /path/to/new-consumer
node examples/external-docs/verify-math-browser.mjs /path/to/new-consumer /path/to/chrome /path/to/playwright/index.mjs
```

For the browser step, use sandboxed Chrome for Testing headless shell 156.0.8078.4, archive SHA256 `c3e50596aef52c58f8fda3c6b3411c33d34c88b177b3ed1c2243359fd3b8ba20`, Playwright 1.64.1 and Poppler's `pdftotext` and `pdfimages`. The verifier never runs JAX code or a TeX process. Source is exact, PNGs are generated from it, and the reader still gets a copyable code block. The recipe is for trusted author input only, not a general TeX conversion or isolation service.

## Observed

- Matplotlib rendered all eight selected real formulas to opaque black-on-white PNGs, each rendered identically on repeat in this environment. Unsupported link, image inclusion and align-environment examples raised errors; no external source was requested. Do not infer support for other macros from these eight.
- Installed CLI check/build succeeded for 27 generated files at each deployment mount. Built pages preserve all eight exact fenced TeX expressions (including newlines), the exact inline source, eight author-written alternative texts and original PNG bytes. The two repeat builds match byte-for-byte.
- Real Chromium: 16 no-JavaScript reading contexts at 320/1280 CSS px, light/dark, LTR/RTL and root/subpath. No document horizontal overflow; all eight local images decode and stay within the viewport width. Four image-blocked contexts still retain source and alt text. All 44 GET/HEAD pairs return expected status/MIME and exact GET body hashes, HEAD bodies empty.
- Four actual PDFs from the dark-theme desktop pages contain all eight source strings (whitespace normalized) and eight embedded images. RTL English punctuation extraction differs from LTR; no general bidi, print accessibility, screen-reader, or PDF/UA claim.

This is a narrow visual fallback, not accessible equation semantics. [W3C guidance](https://www.w3.org/WAI/tutorials/images/textual/) recommends MathML for sites where mathematical notation is substantial. Choose a native math-capable tool for that use case rather than relying on raster images. No Lume Docs runtime or dependency change.
