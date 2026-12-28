# What remains before the 100% gate

**187 tests passed.** Statements, functions and lines are 100%. Branches are **98.36% (2,713/2,758)**. The [strict check](../../.github/RELEASE_CHECKLIST.md) still fails on 45 ranges. This change adds tests and evidence, not package behavior.

The final pass checks static preview GET/HEAD, invalid request paths and a missing 404 file; keeps a clipboard untouched when a button disappears during a tap; checks nested disclosures and empty fences; verifies bounded link diagnostics; and preserves another program's directory during interrupted output replacement. No tests, files or branches were excluded.

[Per-file coverage](coverage-pass-6.json) · [45 exact ranges](pass-6-branch-ranges.json)

## Work through the misses

- **R: Ordinary cases (6).** Test through the CLI, browser, filesystem or documented API.
- **H: Host failure or timing (14).** Reach with a deterministic host failure where possible. Some lifecycle cases have no supported way to happen on demand. Do not rely on a timing race.
- **I: Current invariants (12).** The code that calls them makes these arms unreachable under its current contract. Don't change inputs or weaken guards just for a number.
- **P: Parser or generated-data defenses (13).** Keep these unless a real input proves they can run. Some handle failures in upstream dependencies. Their absence in a fixture isn't proof they can never run.

Line references below identify groups; the JSON links the exact offsets.

| File | Misses | Classification |
| --- | ---: | --- |
| `callouts.js` | 2 | **P** 13/24: fallback when raw marker and parsed text don't agree, or a parsed block lacks its normal structure. |
| `cli.js` | 7 | **R** 60/101/105/110: refused nonregular static output, default serve port, a normal serve with no historical warnings, and default preview port. **H** 20/36: unexpected config stat failure or output changing after validation. **I** 34: the private preview function receives the port already validated by the same CLI. |
| `downloads.js` | 1 | **I** 6: undefined input is handled by the only production caller before this helper runs. |
| `index.js` | 9 | **R** 362: URL parsing rejects malformed external destinations. **H** 49: unexpected source realpath failure. **I** 47/170/368/369: unique route comparison; pager callers always pass a label; earlier checks force this URL path to be local. **P** 132/323/355: parser child structure, generated link positions, and a generated footnote whose target should be in the same tree. |
| `inspect.js` | 5 | **H** 106/109: a file type or length changes between the inventory, stat and read. **P** 42/64/112: missing parser position or definition and unexpected parser failure. |
| `legacy-spa.js` | 2 | **I** 34/57: every producer supplies a leading slash before route decoding; redirect map keys are unique. |
| `output.js` | 2 | **H** 4/36: unexpected stat error, or owner identity changing between checks. Do not remove the second owner check. |
| `preview-files.js` | 2 | **R** 31: watched preview rejects an output leaf that is not a regular file at its exact path. **H** 14: marker type changes between owner checks. |
| `search-client.js` | 1 | **P** 83: body-search HTML supplies `data-body` for every row. The empty-array fallback tolerates a missing attribute. |
| `search-navigation.js` | 1 | **I** 7: the private restore helper is only used after checking that history support exists. This is separate from host history errors, which are tested. |
| `search.js` | 2 | **P** 18/48: parser nodes have children or are text, and the heading index and prose sections come from the same sanitized tree. |
| `serve.js` | 3 | **H** 29/52/73: an aborted or destroyed response and a host close error. Existing tests cover real shutdown, but cannot demand these exact lifecycle states. |
| `site-options.js` | 2 | **P** 43: sorting a source inventory that arrives in a different order from the current producer. **I** 43: compared names are unique in each sort group. |
| `snippets.js` | 2 | **I** 55: the caller skips an undefined snippet config. **P** 98: a positionless code-fence AST node. |
| `source-files.js` | 1 | **I** 3: directory entries cannot share a name. Reversed real directory entries already test order independence. |
| `watch-preview.js` | 3 | **H** 10/93: an ancestor stops being a directory during a scan or a filesystem call fails for a reason other than disappearance. |

**Next:** close the six ordinary cases first, then add stable failure tests for the host cases that matter to users. Review the true invariants separately. Keep defensive parser and filesystem checks; don't feed impossible structures to a private function or mark a guard as ignored to claim 100%.
