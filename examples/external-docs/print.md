# Print actual documentation pages

The default 0.32.1 stylesheet had no print-specific rules; its sidebar and horizontal code scrollers work on screen but clip code on paper. mdBook provides a [dedicated printable book](https://rust-lang.github.io/mdBook/guide/reading.html) and [printer CSS](https://rust-lang.github.io/mdBook/format/theme/index.html). Lume Docs needs readable individual pages, not a book renderer. The [MDN print media guide](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Media_queries/Printing) describes print-only layout and media rules.

## Source pins

- Rust Book [English data-types page](https://github.com/rust-lang/book/blob/0dc9b6b273e51160f839868c1b8287a4e4221cec/src/ch03-02-data-types.md), blob `b95f01913d25096145df62f13cd67b903fa2d11b`.
- Actual [community Arabic translation](https://github.com/Khaled-Ghallab/book-rust-ar/blob/f01222ab7c286f478053bd39b762f3c8603e85f3/src/ch03-02-data-types.md), blob `64dbcc773809d12a482e0f3e5f71b731436e6983`. The upstream table labels remain in English.
- Both Rust repositories offer MIT/Apache-2.0 licenses; the fixture preserves the shared MIT license blob `25597d5838fa4cd7ff5c3c2bb1d1b4c3731eda7f`.
- [Lume SSR stream example](https://github.com/sathvikc/lume-ssr/blob/285c7ec8d28d39566b0c004421ea4bb8f259f07d/docs/api-streams.md), blob `a762f1a61b3979b4dc1cace68c47bb57b0c671e5`, MIT license blob `f8e51e5afd2bddaefaf7a6101eacff9d4a20ac98`.

Take the actual first prose paragraph, two complete tables and Rust code fence from each language source. Include the actual SSR JavaScript inventory example unchanged (English source in both fixtures), and add marked callout, closed disclosure and navigation controls to exercise the surrounding theme. No source code executes. Licenses and pinned links appear in the disposable consumer; no external source text is committed. This is an excerpt, not a full book conversion.

## Replay

Install the exact old 0.32.1 and new 0.32.2 tarballs in separate disposable projects. Use Playwright 1.64.1 and sandboxed Chrome for Testing headless shell 156.0.8078.4 (see [browser setup](rtl-versions/README.md)). Run each:

```sh
node examples/external-docs/verify-print.mjs /path/to/rust-book /path/to/arabic-book /path/to/lume-ssr /path/to/consumer /path/to/chrome-headless-shell /path/to/playwright/index.mjs - > /path/to/consumer/observations.json
python examples/external-docs/check-print.py /path/to/old-consumer /path/to/new-consumer /path/to/lume-ssr
```

The last argument can be a local print stylesheet instead of `-` to exercise that existing custom-theme mechanism. Python verification uses pdftotext and PyMuPDF, not package dependencies. Browser requests outside the local preview are blocked. PDF output stays local.

## Observed

A4, browser PDF with 12mm margins, background graphics off, JS disabled, light/dark and two languages at root and `/project/`: eight paired PDFs, two pages each. Baseline loses the ends of the Rust `expect` call and the SSR import and response lines (including `<Seasonal>`) in **all eight**. Patched PDFs contain both exact full programs in all eight after removing only whitespace introduced by PDF wrapping. Table cells, callout, source link annotations and license link remain. All sampled output text spans lie within page bounds. The print nav marker is absent; closed disclosure text remains absent, and two additional explicit-open PDFs per package include it.

The dark-mode baseline PDF rendered gray body text (`#95999e` observed on a white page); the patch renders `#111111`. Inline code isolation fixes the RTL table's `98_222` and `0b1111_0000` literal ordering. Representative first/second pages were rasterized and visually inspected in both languages and both original/changed styles. The upstream untranslated plain-text table values such as 8-bit still follow their surrounding bidi context; this is not a general language or export engine. Code wraps across lines and may cross a page; no pagination guarantee.

All eight screen screenshot hashes and sampled screen layout properties match exactly between installed packages. The established 2.8 release corpus (ten pinned versions, 406 reading pages) builds 459 files at each of `/` and `/lume-js/`; only `_lume/site.css` changes at each base, 916 other files byte-identical, including historical links/anchors and redirects. The three existing pinned unavailable-link exceptions remain. The change is print-only CSS; HTML, runtime JS and dependencies stay unchanged. No claim about full book output, alternate browsers, physical printers or accessible/tagged PDFs.
