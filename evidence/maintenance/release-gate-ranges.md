# Why the strict gate is still closed

**204 tests passed.** Statements, lines and functions are 100%. Branches are **99.13% (2,756 of 2,780)**. The strict gate still fails, with 24 missed ranges. No source behavior was changed or hidden from coverage to get those numbers, and there is no version bump or tag.

[Coverage receipt](coverage-pass-7.json) · [24 exact missed ranges](pass-7-branch-ranges.json)

## What we verified

The [earlier checklist](remaining-branches.md) identified six cases using ordinary inputs and 14 requiring controlled host or connection failures. The new tests cover all 20. They use the real CLI, real loopback connections, real temporary files and scoped failure injection for the underlying Node APIs.

- The CLI chooses its default port, refuses an output that moves after validation, and reports a denied config file. It doesn't expose an output file through a symlink.
- A server drops an aborted response, releases its snapshot after a host close error, and doesn't run layout for a destroyed response.
- The builder preserves both directories if output ownership changes. Inspection rejects a file that changes type or grows unexpectedly. Watched preview ignores a marker whose type changes, retains the last good build on a failed scan, and recovers after a valid edit.
- Quoted lists and reference links remain normal Markdown rather than being mistaken for alerts.

## The 24 misses

**Invariant** means the current production caller cannot send the value needed to enter that range. **Defense** means the remaining range expects parsed or generated data to be different from its normal shape, or an upstream dependency to fail. Neither label is a coverage exemption. These are still reported and still fail the strict check.

| File and line | Type | Why it remains |
| --- | --- | --- |
| `callouts.js:24` | Defense | After the original text matches a standalone alert marker, Remark normally makes the first text node the marker itself or a marker followed by a newline. Keep the fallback for a different parser shape. A real reference-linked marker stays a quote and is now tested at the earlier guard. |
| `cli.js:34` | Invariant | This private preview helper is only called after the CLI validated the same integer port. The default and explicit valid ports and rejected invalid arguments are tested. |
| `downloads.js:6` | Invariant | Its only production caller skips the helper when downloads are undefined. |
| `index.js:47` | Invariant | The route comparator only sees distinct generated routes; duplicates are rejected before sorting. |
| `index.js:132` | Defense | Heading text comes from a sanitized tree: ordinary non-text nodes encountered here supply children. Keep an empty fallback for a changed producer. |
| `index.js:170` | Invariant | Both pager callers supply a validated text label. Neither calls the local helper without it. |
| `index.js:323` | Defense | Ordinary Markdown links have positions, generated landing links have a field name, and generated footnotes take their own handling. An unmarked synthetic link would need a different producer. |
| `index.js:355` | Defense | The current parser makes the footnote source and target together. Keep the missing-target error in case a future parser or transformer breaks that relationship. |
| `index.js:368–369` | Invariant (2) | Earlier guards reject empty, malformed, protocol-relative and explicit-scheme values or handle them separately. The rest resolves against the fixed local origin. The fallback still protects a future change to those earlier rules. |
| `inspect.js:42,64` | Defense (2) | Remark attaches positions to the diagnostic nodes and parses unresolved references as ordinary text. It doesn't emit a link-reference node that can't be resolved in the same document. |
| `inspect.js:112` | Defense | An unexpected parser exception is possible but wasn't reproduced from a normal document. Preserve the manual-review response. Deliberately breaking a dependency just for a count wouldn't prove a usable migration path. |
| `legacy-spa.js:34,57` | Invariant (2) | The three route producers put a slash at the beginning before decoding; redirect object keys compared during sorting are unique. |
| `search-client.js:83` | Defense | Every generated row in body mode has `data-body`. An empty array is a sensible fallback if some external host alters those nodes. |
| `search-navigation.js:7` | Invariant | The inner save reader is only used after the same closure has checked browser history support. Restricted reads and writes that occur in a supported browser are already tested. |
| `search.js:18,48` | Defense (2) | The prose walker gets normal sanitized nodes, and the heading list and its section map come from that same tree. Keep both fallbacks for a different producer. |
| `site-options.js:43` | Invariant / Defense (2) | Directory sort inputs are unique in each group. With the current inventory order and V8, the remaining comparison direction wasn't called. Don't change public ordering or rely on a guaranteed engine sort-call order. |
| `snippets.js:55` | Invariant | The caller skips an undefined snippet configuration before this helper. |
| `snippets.js:98` | Defense | Parsed Markdown code fences already have positions. A future generated fence could lack one, and should still get a usable error. |
| `source-files.js:3` | Invariant | A directory inventory cannot contain two entries with the same filename. Both real ordering directions are tested. |

**Do not release yet.** Preserve these guards while reviewing which invariants can be expressed more simply for a genuine maintenance reason. Do not remove an error-handling branch, loosen validation, fabricate malformed internal objects or add ignore comments to announce 100%. The existing gate will continue to block main and a public release until the requirement is genuinely met or the maintainer explicitly chooses a different one.
