# Inspection survives a parser failure

The release-readiness review pointed out that a parser can fail on valid Markdown if the host limits its stack. The new test runs the real local CLI in a separate child with a smaller stack. The fixture is a nested quote that the normal runtime accepts. The constrained child reports that page as unscanned with a `parse-failure` finding, then reports the sibling Markdown page normally. There is no change to production code, resource limits or the file format.

The same test passed on Node 20.20.2, 22.23.5 and 24.24.0. Full Node 24 validation passed **205 tests** and the browser, docs and packed-consumer checks.

**Strict is still red.** Statements, functions and lines are 100%; branches are **99.17% (2,757/2,780)**. This closes one of the previous 24 ranges. The rest keep the [prior classification](release-gate-ranges.md). No version bump, tag, deployment or publication.

[Current receipt](coverage-pass-8.json) · [23 remaining ranges](pass-8-branch-ranges.json)
