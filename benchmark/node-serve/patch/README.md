# 0.40.1 trailing-dot route regression

Independent review found a real difference: a valid source named `foo..md` emits `foo./index.html`; the generated link and static preview worked, but request-time serving returned 404. See the [failing regression](baseline.txt), replayed on 0.40.0 with the checkout path redacted.

The source filename grammar requires a leading ASCII letter, digit or underscore and disallows a final dot. Removing the Markdown extension can nevertheless leave one or more trailing dots in the generated route. Ordinary assets retain their extension and have the same safe character set. The correction accepts such non-dot-start segments only as exact known output keys in the validated memory map. No filesystem path, URL normalization, case folding, extra decoding or broader source/config route grammar was introduced. Unknown dotted paths get the generated 404. Hidden, dot, parent, encoded slash/backslash, encoded percent, control and empty interior segments still get the fixed invalid-request 404.

The new regression covers both mounts, known literal and encoded routes, slashless and explicit index spellings, adjacent punctuation, a dotted text asset, static generated links and actual preview/serve GET/HEAD parity. Three unknown dotted names and 15 malformed/hidden/traversal requests (GET and HEAD) per mount remain 404. The full source suite passed [128 tests](tests.txt); all [five tests against the installed package](installed-tests.txt) passed. Both own-site static mounts check/build 17 pages and five assets. Actual Chrome for Testing156.0.8078.4 in four root/project × JavaScript on/off contexts navigates the generated link, receives identical article bytes from the encoded URL and gets404 on an unknown dotted path ([receipt](trailing-dot-browser.json)).

Installed 0.40.1 tarball SHA256 `25d82d25b69e49061a81e3b615c86182fb42507b98a172f9f6090dd65b09e2bb`, 288,317 compressed bytes. The earlier measured installed comparison differed from 0.40.0 in exactly three packaged files: `package.json`, `src/serve.js`, `content/release-notes.md`. Same tarball hash after restoring lost scratch. The full 0.40.0 corpus receipts remain intact; a fresh 0.40.1 corpus replay passed historical root/sub and localized root before a cloud reset lost its raw receipt. The full replay is not asserted as complete for 0.40.1; independent fresh replay is the remaining review gate. Static generator code, runtime dependencies and browser assets are unchanged. No performance claim; the earlier timing methodology now correctly labels pooled warm samples.

## Replay

Run `npm test`. To exercise the same server suite against an installed tarball in a clean consumer, copy `tests/serve.test.js` there and replace its relative `../src/` imports/CLI URL with the installed package path. With the same Chrome and Playwright Core pins as the parent benchmark:

```sh
node benchmark/node-serve/patch/trailing-dot-browser.mjs PACKAGE PLAYWRIGHT CHROME
```

No external service or deployment is required.
