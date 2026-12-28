# Body search finds sections inside lists

A heading in a tight Markdown list used to appear in search, but words under it could point to the page instead of that heading. The renderer already placed the heading in the right spot; the index treated the whole list item as one block. The fix keeps the text on either side of a heading separate and uses the same existing heading link.

For example:

```markdown
- Before the heading.
  ## Nested guide
  Find me with search.
```

Searching for the sentence now points to `#user-content-nested-guide`. The preceding words still point to the page. The regression also checks loose and nested lists, consecutive sections, ordinary headings, inline code and footnotes. Fenced code is still excluded. Title-only search is unchanged.

[Before screenshot](search-section-before.png) · [After screenshot](search-section-after.png) · [Browser and build replay](replay.json)

## What changed

| Check | Before | After |
| --- | ---: | ---: |
| Package tarball | 296,728 B | 297,142 B |
| Unpacked package | 938,254 B | 939,806 B |
| Package files | 120 | 120 |
| Median site-build wall time | 107.99 ms | 110.71 ms |
| Median site-build CPU time | 124.90 ms | 126.52 ms |

The 414-byte tarball increase is all build code; browser scripts are identical. On this host, the candidate's build medians were slower. Fifteen paired warm builds varied substantially, so this is a local measurement, not a general slowdown estimate. [Archive hashes](package.json) · [Raw times and replay](replay.json).

Lume Docs' own site (62 files across both mounts), and the pinned Starlight and VitePress samples (48 files across both mounts), were byte-identical. On the fixture, only the body-search index changed. Chromium matched the new section link and successfully followed it. [External samples](real-corpora.txt)

## Checks and limits

All 206 tests passed on Node 20 and 24. Browser and installed-package checks passed at both mounts. Statements, functions and lines are 100%; 2,793 of 2,816 branches ran (99.18%). No new range was left uncovered. The same 23 branch misses still keep the strict release check red. [Exact ranges](coverage.json) · [Earlier classifications](../release-gate-ranges.md).

This is a development checkpoint. It does not change the version or publish a package.
