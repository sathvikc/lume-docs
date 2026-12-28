# Read-only Markdown tasks have names

The normal GFM renderer already produced disabled native checkboxes. In Chrome's accessibility tree they appeared as checkbox roles with empty names, even when adjacent text was visible. This patch uses that same adjacent author text to name each control.

[Actual VitePress example at 390 pixels](vitepress-task-list.png). The screenshot is byte-identical before and after: the visual layout and checked state did not change. The [browser receipt](../../releases/0.44.11-replay.json) records the change that screenshots cannot show: the two exact controls have accessible names in the new tree.

- VitePress example: two exposed empty names become the two authored task descriptions.
- Lume Docs' existing PR checklist: five empty names become the five corresponding check descriptions, including inline code.
- Mixed Arabic/Japanese/English tasks: the parent and child have separate names, meaningful image alternatives supply a name, and the intentionally empty image alternative remains unnamed rather than inventing a label. Checked/unchecked and disabled states are unchanged.

The Chrome DevTools Accessibility and DOM domains match each exposed AX checkbox to its exact backend DOM node. The proof runs with JavaScript disabled, in request-time and prerender delivery at both bases, against independently installed old and new archives. Built and served output match. This is measured browser behavior, not a screen-reader or whole-site conformance certification.

Reproduce with `CHROMIUM=/path/to/chrome PROOF_DIR=/path/to/screens node benchmark/task-labels/verify.mjs /path/to/0.44.10-checkout`. The script fetches the exact VitePress Markdown and license temporarily, verifies their Git blob hashes, and extracts only the Task Lists example. It reads the previous repository's checklist by its verified blob. No external source is retained in the repo.
