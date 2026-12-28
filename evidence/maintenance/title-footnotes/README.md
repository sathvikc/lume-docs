# Footnotes in page titles

The first H1 supplies the page's plain name. Previously a reference in that heading was removed while the generated return link remained; valid Markdown failed the link check. The native link now stays in the visible title.

[Actual 390-pixel browser screenshot](title-reference.png): two references in the heading and a third in the body all point to one note. The displayed heading includes the references; the navigation name is plain, without the reference numbers. The browser trace confirms a round trip for each separate return link. The screenshot after clicking the first note was byte-identical because the entire short document fits in one viewport.

The exact [replay receipt](../../releases/0.44.13-replay.json) records old check/build/serve errors, new generated reading/search sizes, the exact native links and 160 completed round trips. No browser JavaScript is needed for the reading interactions.

A real [pinned Russian VitePress footnote excerpt](https://github.com/vuejs/vitepress/blob/82705dd4c47e349ca05fab497283b5fa618f43b7/docs/ru/guide/markdown.md) serves as the unmodified body-footnote control. A separate copy deliberately adds a reference to its first heading; that is a controlled variant, not a report of real title-footnote usage. The upstream parser's [heading and footnote node contract](https://github.com/syntax-tree/mdast#heading) and the actual installed parser support the input; no external first-H1 title-note document was located in the checked corpus.

Replay with [verify.mjs](../../../benchmark/title-footnotes/verify.mjs) and an exact 0.44.12 checkout. The script downloads the pinned VitePress source and license and verifies their blob hashes; `PINNED_DIR` can point to the same locally cached `LICENSE` and `markdown.md` bytes. The source is not copied into this repository.
