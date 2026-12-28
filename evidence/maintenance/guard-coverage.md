# Directory guards and boundary tests

**Decision:** Use the result of `lstat().isDirectory()` as the non-following directory check. `lstat` reports the type of the link itself, not the file it points to. If that result says “directory”, it cannot also say “symbolic link”. This removes repeated type checks, not the no-follow rule. The code still uses `lstat`, and output ownership still requires the exact marker file and contents.

No other guard was removed. The locks, staging and rollback rules stay the same. Using `stat` instead would follow links and is not an alternative here.

## Proof

- Actual directory and directory symlink have opposite type flags. The symlink still fails the output ownership check. The watcher only fingerprints the link itself.
- A symlinked build lock cannot hold up a watched 404. An absent 404 file still returns a normal missing response. A controlled transient read failure proves the watcher rechecks the same output before claiming the file is missing.
- Inspection accepts 20,000 real empty files and rejects 20,001 before scanning the file contents.
- The own site builds 31 identical files at each of two bases. The sorted file-manifest SHA-256 is `28831b24c348963f58252c7e44c6dffb25c1f03069a79d15e1a7e4e1aaae5738` for root and `4eb727fc96bee7b015a8d7d3afb4231bd0d388a6f81b00b71653417701a7165c` for `/lume-docs/`. This includes every emitted script and style; no visual change or speed claim.
- Full validation passes on Node 24 with Chromium. The tarball is 296,728 B compressed and 938,254 B unpacked. Nothing was published, and the package remains 0.44.8.

Coverage is **100% statements, lines and functions; 97.59% branches (2,679/2,745)**. The strict main/release check still fails on 66 branch ranges. See the [current receipt](coverage-pass-4.json) and [locations](pass-4-branch-ranges.json); each location is start line, start column, end line and end column. We did not suppress or skip any reported branch.

## Keep these as guards

- **Browser and host faults:** closed sockets, file changes mid-read and restricted history are legitimate failures. Test them with a controlled host or browser failure where practical. Don't build a timing-dependent test just for coverage.
- **Parser assumptions:** the renderer gets footnote IDs and links from the same parsed document. A missing generated target is an internal invariant failure, not an ordinary source feature. Keep the error.
- **Path and route validation:** don't remove seemingly redundant checks that would protect a future caller or a platform difference. The small cleanup above relies on the documented type contract of the exact filesystem call, not on a guess about all incoming data.
