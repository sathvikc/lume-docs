# Headings inside real footnotes

The GFM parser's own fixtures exercise Markdown headings inside note definitions. One missing note heading was incorrectly used as the whole page's title. The fix keeps it where the author wrote it.

| Before | After |
| --- | --- |
| [Note 5 has no heading](before-note-five.png) | [Note 5's heading is visible](after-note-five.png) |

Both screenshots show the actual 390-pixel reading view after following the fifth footnote reference, with JavaScript disabled. The same heading ID is retained; only its placement and meaning are corrected. Notice the restored outline link and distinct page names in the pager.

A search for `heading (atx)?` used to return nine rows, including page roots and unrelated headings. Now it returns the three correct note-heading links, one in each source page. The [raw browser receipt](../../releases/0.44.14-replay.json) includes the native link pairs, final search rows, package sizes and timings.

The inputs are three unmodified fixtures from [micromark-extension-gfm-footnote 2.1.0](https://github.com/micromark/micromark-extension-gfm-footnote/tree/df527f58c1cc92f2b212d02e1fe967e02d881ca9/test/fixtures): `constructs-in-footnotes-first.md`, `constructs-in-footnotes-after-blank.md` and `constructs-in-footnotes-rest.md`. The recipe verifies every source blob and the MIT license. These are upstream test documents, not a claimed third-party production deployment.

Replay with [verify.mjs](../../../benchmark/footnote-heading-scope/verify.mjs) and an exact 0.44.13 checkout. Set `UPSTREAM_CHECKOUT` to the pinned upstream checkout if desired; the recorded Git blob hashes remain required. No third-party source is copied into this repository.
