# Footnotes in another language

The Russian VitePress guide uses ordinary Markdown footnotes. Before this change, the generated English labels inherit Russian language metadata. The page looks the same after the change, but the generated heading, return-link name, outline and search heading now carry English/LTR metadata.

[Actual 390-pixel page screenshot](russian-footnotes.png) — before and after hashes match. The [browser receipt](../../releases/0.44.12-replay.json) records native Chrome accessibility names and their DOM language metadata side by side.

| Input | Name before | Name after | Language before → after |
| --- | --- | --- | --- |
| Russian guide | Footnotes | Footnotes | ru → en |
| Arabic with no translation | Back to reference 1-2 | Back to reference 1-2 | ar → en |
| Arabic with translation | Back to reference 1-2 | العودة إلى المرجع 1-2 | ar → ar |

Authors can supply their own values through `messages.footnotes` and `messages.footnoteBack`. The latter includes `{count}` exactly once. The generated footnote heading changes in the outline and search; authored headings, fragment IDs and backlinks stay the same.

Replay using [verify.mjs](../../../benchmark/footnote-locale/verify.mjs) with an exact 0.44.11 checkout and installed Chrome for Testing. The script fetches the pinned VitePress source and license and validates their Git blob hashes. If needed, set `PINNED_DIR` to a folder containing the same `LICENSE` and `markdown.md` bytes. The input is not copied into the repository. This is measured browser accessibility behavior, not a screen-reader or conformance certification.
