# Migrate Unicode filenames without changing the route grammar

**Decision:** Keep the existing ASCII source/route grammar. Use a separate, explicitly reviewed copy of the source. Preserve Unicode text and heading IDs; handle old HTTP paths at the host you control.

## Real source

[datawhalechina/self-llm](https://github.com/datawhalechina/self-llm/tree/4da223bd0a25eeedc247696b1de51deafb58563e), pinned commit `4da223bd0a25eeedc247696b1de51deafb58563e`, contains 308 Markdown paths, 232 of which contain non-ASCII characters (75.3%). Its [Apache 2.0 license](https://github.com/datawhalechina/self-llm/blob/4da223bd0a25eeedc247696b1de51deafb58563e/LICENSE) and eight individual source/blob identities are verified by the preparation script. No upstream documents, code blocks or image files are checked into this repository. The disposable transformed copies link to the original source and license; retain applicable notices/attribution and identify modifications when publishing them.

The proof uses the original model catalogue's two sections and four real tutorial excerpts up to their first specified section boundary:

| Original file (relative to `models/` except the catalogue) | Reviewed copy |
| --- | --- |
| `support_model.md` | `index.md` |
| `BaiChuan/01-Baichuan2-7B-chat+FastApi+部署调用.md` | `baichuan/fastapi.md` |
| `BaiChuan/03-Baichuan2-7B-chat接入LangChain框架.md` | `baichuan/langchain.md` |
| `Atom/02-Atom-7B-Chat Lora 微调.md` | `atom/lora.md` |
| `Atom/03-Atom-7B-Chat 接入langchain搭建知识库助手.md` | `atom/langchain.md` |

Two original PNG assets are copied byte-for-byte. The source catalogue contains raw Chinese, encoded Chinese, encoded spaces and plus signs. Links outside the selected pages point to the pinned original only after confirming their targets in the Git tree. Three genuinely missing upstream links (a missing `models/` prefix and two stale tutorial script paths) were explicitly corrected against the pinned tree; they are not failures caused by Unicode. The proof does not claim to import the full repository.

## What the installed package does

At both / and /manual/, installed 0.38.1 rejects the original source layout in `inspect` and `check`, and rejects literal and encoded Unicode navigation/redirect routes. The existing HTTP redirect exporter rejects those routes too. Nine unsafe local URL controls, a case collision, and a symlink fail per base; an ordinary in-root dot traversal resolves. The author-side proof rejects conflicting full source paths (NFC/NFD and case), conflicting full destination paths (case), output parent collisions, encoded dots/separators, double encodings, malformed UTF-8 and related invalid references. This is deliberately a narrow reviewed-path fixture, **not** a general-purpose URL sanitizer or Unicode filesystem importer.

After copying, the installed build accepts all five pages; the actual parsed heading and code signatures remain intact. Repeated builds have identical output hashes, and the two PNGs retain their original hashes. Both bases include the same five pages, eleven secondary headings, four code blocks and three image references.

## Browser and direct HTTP checks

Actual sandboxed Chromium 156.0.8078.4, width 320/1280, JavaScript enabled/disabled, two bases (eight contexts):

| Checked | Passed |
| --- | ---: |
| Page reads | 40 |
| Code blocks, exact language and text hash | 32 |
| Heading IDs | 88 |
| Local image loads, alt and PNG hash | 24 |
| Hypothetical old-path link plus incoming fragment | 64 |
| Keyboard-activated crosslinks and catalogue section links | 48 |
| Visible matching search links per localized query/complete list | 24 |

Each context also opens a search result by keyboard without requiring JS on the destination. No outside requests, page errors or document-width overflow in these tested contexts.

The tiny loopback proof host serves only preloaded generated static files and four exact old filename-based route mappings. These are **hypothetical old same-origin HTTP URLs**, not the source project's observed public routes. It produces a 302 whose Location is the known ASCII route; it deliberately drops old query parameters and never derives a location from user input. Chromium retains the incoming fragment as described in [RFC 9110 §10.2.2](https://www.rfc-editor.org/rfc/rfc9110.html#section-10.2.2). The 24 raw HTTP positive checks include lower-case hex escapes, percent-encoded plus and literal plus; the 27 negative checks include encoded slash/backslash/dot, malformed encoding, double encoding, unknown normalized forms, wrong space spelling and incorrect mount. Unknown paths result in 404.

The local proof says nothing about Cloudflare Pages, Netlify, GitHub Pages or other providers' actual Unicode redirects. Verify provider-specific behavior before using any such mapping. You cannot redirect old GitHub URLs or other origins you do not operate; a hash-based route fragment is not sent to the server. Keep the core's current traversal/symlink restrictions.

## Replay

From the Lume Docs checkout (Node 24.24.0, `npm ci --ignore-scripts`):

```sh
git clone --filter=blob:none --no-checkout https://github.com/datawhalechina/self-llm.git ../self-llm
git -C ../self-llm fetch origin 4da223bd0a25eeedc247696b1de51deafb58563e
git -C ../self-llm update-ref HEAD 4da223bd0a25eeedc247696b1de51deafb58563e
npm pack --pack-destination /tmp
mkdir -p /tmp/lume-unicode-consumer
npm install --prefix /tmp/lume-unicode-consumer /tmp/lume-docs-0.38.1.tgz
node benchmark/unicode-path-migration/prepare.mjs \
  ../self-llm /tmp/lume-unicode-consumer/node_modules/lume-docs/src/cli.js \
  /tmp/lume-unicode-output > /tmp/lume-unicode-prepare.json
node benchmark/unicode-path-migration/browser.mjs \
  /tmp/lume-unicode-output /tmp/lume-unicode-prepare.json \
  /path/to/playwright-core/index.mjs /path/to/chrome-headless-shell \
  > /tmp/lume-unicode-browser.json
```

Use a fresh output directory, installed Playwright Core and sandbox-capable Chromium. The source checkout needs network access to retrieve pinned Git blobs; no content from it is executed. Scripts and compact receipts are here for independent reproduction, not package features. No runtime/dependency/API/version change.

Final verification: Playwright Core 1.64.1; the final installed tarball SHA-256 was `3252004a96fdbe8fc5dfd88092b9f0bfe4884ea1a90387279f6f012d891da2ab`. It differs from the baseline installation in only four documentation files; runtime, dependencies and TS declarations are byte-identical. Final installed preparation and browser receipts matched the committed JSON exactly. The two repeated migration builds produced 15 identical files each. All 118 package tests and both self-site check/build mounts passed. The existing ten-version, 403-page historical Lume.js corpus retained 456 exact generated files per mount, including the three existing declared unavailable-source-link warnings. No TS behavior was changed or separately retested.
