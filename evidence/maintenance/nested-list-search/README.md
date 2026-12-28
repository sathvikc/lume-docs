# Find the introduction to a nested list

Body search omitted visible parent text in tight nested Markdown lists. It indexed the children but skipped the text next to them. An ordinary reader could see that sentence but never find it by search.

The real example is the Node.js 24.13.0 Permissions page. Searching for “following features will be restricted” used to return no results. The same query now links to Permission Model constraints.

[Before](node-search-before.png) · [After](node-search-after.png) (Chromium, 390×844)

The new index preserves each visible run of text before or after a nested block, heading, fenced code block or thematic rule. It does not combine a parent's sentence with the child's text. Fenced code still does not appear in the index. Title search stays unchanged.

[Exact versions, archive hashes, bytes, query checks and timings](../../releases/0.44.10-replay.json). Reproduce with `CHROMIUM=/path/to/chrome PROOF_DIR=/path/to/screenshots node benchmark/nested-list-search/verify.mjs /path/to/0.44.9-checkout`. The script retrieves the exact upstream Markdown and license into a temporary directory, verifies Git blob hashes, and adapts only eight API-link definitions to official versioned destinations. Third-party source is not stored in the repository. Screenshot and browser claims are for this Chromium run, not a complete accessibility audit or physical-device test.
