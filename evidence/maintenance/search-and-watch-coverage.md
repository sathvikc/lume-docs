# Search and watch checks

**183 tests passed.** Statements, lines and functions remain at 100%; branches reached **98% (2,700 of 2,755)**. The strict gate still reports 55 unexecuted ranges. No runtime code, vendor pins, version or public API changed.

- Body search leaves out actual fenced code in tight lists, loose lists, nested lists and blockquotes. Inline code and ordinary prose are still searchable. The checks verify that the sample renders as code before testing the index. An unindented line in the first draft was prose, not a code-block bug.
- The search renderer accepts 20,000 short entries and explains how to reduce a collection that reaches 20,001. Search still handles an unavailable native segmenter, an empty query, and a browser that refuses history access.
- Both CLI `check` and `serve` name the affected collection in historical-link warnings. A warning for the archive does not affect the current page.
- Watched preview notices changes to the dark logo and second stylesheet. It refreshes those exact files and keeps the light logo and first stylesheet unchanged.

[Coverage receipts](coverage-pass-5.json) · [Exact missed ranges](pass-5-branch-ranges.json). The checker also rejects inline coverage-ignore directives in authored JavaScript.

## What stays open

The missing ranges are not all alike. Some are ordinary browser/port/IO fallback cases that still deserve a test. Some require observing an exact OS error at an exact time; use deterministic host injection instead of a flaky race. Others are internal guards for impossible validated inputs: e.g. the legacy resolver constructs a leading slash before checking it, and a pager label is always supplied by both of its callers. Keep these contracts visible. Do not remove a defensive check or claim coverage from a call shape that public inputs cannot produce.

Main and release readiness still require a separate review and a green strict gate.
