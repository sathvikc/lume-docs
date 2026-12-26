# Migrate existing vector diagrams without publishing SVG

## Decision

Keep the original SVG outside the published docs tree. Export and inspect a PNG at author time, use ordinary Markdown images and link to a full-size PNG if needed. This requires no new Lume Docs feature, dependency or setting. A static raster export loses vector zoom, selectable diagram text, interaction and animation; it is a poor fit for sites where those are essential.

[SVG 2 processing modes](https://www.w3.org/TR/SVG/latest/conform.html) distinguish image embedding from an independently navigated document. An image-only allowlist would not make a published SVG safe to open directly. [resvg](https://github.com/linebender/resvg) renders the static subset, not scripts or animations, and can resolve resources during author-side processing. We do not treat it as an untrusted-input sanitizer or claim that it protects against malicious XML, local references, resource exhaustion or parser vulnerabilities. The five inputs here are reviewed, pinned diagrams from real open-source docs; use a maintained renderer in your trusted author environment. Lume Docs does not inspect the actual formats of all author-provided raster bytes or secure a hostile filesystem. Do not rename SVG to PNG or intentionally publish the SVG through a separate download or host rule.

## Real source evidence

Both source repositories provide MIT/Apache-2.0 licenses; the probe verifies their license blobs, selected Markdown and SVG blobs in [results.json](results.json), and copies licenses into the temporary proof. No upstream diagrams, prose, fonts or screenshots are committed. This is a five-reference excerpt study, not a full mdBook migration.

| Actual reference | Source form | Original SVG |
| --- | --- | ---: |
| [Rust Book ownership](https://github.com/rust-lang/book/blob/0dc9b6b273e51160f839868c1b8287a4e4221cec/src/ch04-01-what-is-ownership.md) | Raw image, original alt retained | 5,284 B |
| [Rust Book recursion](https://github.com/rust-lang/book/blob/0dc9b6b273e51160f839868c1b8287a4e4221cec/src/ch15-01-box.md) | Raw image, original alt retained | 3,145 B |
| [Rust Book asynchronous tasks](https://github.com/rust-lang/book/blob/0dc9b6b273e51160f839868c1b8287a4e4221cec/src/ch17-00-async-await.md) | Raw image, original alt retained | 4,901 B |
| [Rustc dev guide MIR debugging](https://github.com/rust-lang/rustc-dev-guide/blob/20b304cc79992f6533bfd0342d5555c6b4294afb/src/mir/debugging.md) | Markdown image, original alt retained | 19,586 B |
| [Rustc dev guide MIR construction](https://github.com/rust-lang/rustc-dev-guide/blob/20b304cc79992f6533bfd0342d5555c6b4294afb/src/mir/construction.md) | Markdown link to detailed image | 17,913 B |

The source tree refuses all five original SVG files. With the originals removed, the three raw image elements disappear from the article and the two Markdown references fail validation. Converting all five at 1600 pixels wide gives four ordinary images and five full-size PNG links. The original description of the four inline images is retained (raw multiline alt whitespace is normalized); the link-only reference remains a link.

## Replay

Use Lume Docs 0.38.0 installed in a separate consumer. Check out the two exact commits above, install Playwright Core 1.64.1 separately, and supply the [resvg v0.51.0 standalone executable](https://github.com/linebender/resvg/releases/tag/v0.51.0) and Chrome for Testing 156.0.8078.4. The measured Linux x86-64 resvg archive SHA256 is `e2a3e1fd663fe4d1bb9569b8080dd86115194a47cdf3462c98bdcb2f1c453bb8`; Chrome headless shell archive SHA256 is `c3e50596aef52c58f8fda3c6b3411c33d34c88b177b3ed1c2243359fd3b8ba20`. Set `SVG_PROBE_FONT_DIR` to a directory containing the three named Liberation font files if the Linux default differs. The probe records their hashes, uses a new empty resource directory, explicit font choices and repeat renders; it does not execute upstream project configuration or build scripts.

```sh
node benchmark/svg-migration/probe.mjs \
  /path/to/book /path/to/rustc-dev-guide \
  /path/to/consumer/node_modules/lume-docs/src/cli.js \
  /path/to/new-proof-directory /path/to/resvg \
  /path/to/playwright-core/index.mjs /path/to/chrome-headless-shell
```

This writes disposable fixtures and actual browser screenshots, then prints the results JSON. Use a new directory for every run.

## What the conversion showed

- The five real SVGs total 50,829 bytes; their PNG derivatives total 423,450 bytes (8.3× larger at this resolution, before any transport compression). Small logos and larger diagrams can warrant different resolutions. Repeated renderer output matched byte-for-byte with the same inputs, options and fonts.
- A first trial of the simple resvg command without font flags on this machine successfully wrote a PNG but warned about missing Times fonts; visual inspection showed the ownership table labels completely gone. An earlier resvg-js trial with DejaVu substitutes overlapped table borders. Explicit Liberation fonts recovered the labels and alignment in the tested ownership rendering; the MIR control-flow case uses Liberation Mono. All five final images were visually inspected. Dense labels/edge crossings still warrant author review; this is not a pixel-fidelity or accessibility-equivalence claim.
- Actual sandboxed Chromium at root and /manual/, 320 and 1280 CSS pixels, JavaScript enabled and disabled: 40 article reads with no document overflow, 32 loaded images with matching alt text, 40 keyboard-activated full-size links with exact PNG bytes and MIME. No outbound requests or page errors. The complex diagrams are small in a narrow viewport; open the linked PNG for detail and keep prose equivalents in real docs.
- At each base, the installed CLI refused six SVG-in-source cases (the five originals and a synthetic active SVG), four SVG/remote URL references and an SVG theme logo. Raw SVG/script/event/image markup in a controlled page did not survive as active markup; some script text remained as inert prose. All 48 attempted direct SVG navigations in the eight browser contexts returned 404, and no synthetic title marker executed. The synthetic external image reference was not requested. These are checks of the existing policy, not an SVG sanitizer test. The active control was never rasterized.
- All 16 files per base matched after repeated builds. No runtime change, third-party reader resources, new SVG support or deployment.

The default font failure can be reproduced on a machine missing Times/Courier equivalents by trying the bare author command, then comparing the labeled rendering with explicit fonts:

```sh
resvg --width 1600 --background white path/to/trpl04-01.svg /tmp/default.png
resvg --width 1600 --background white --serif-family "Liberation Serif" --font-family "Liberation Serif" path/to/trpl04-01.svg /tmp/review.png
```

The first may work on machines with an appropriate installed font; the failure was observed here, not assumed everywhere.

## Regression checks

The final package's runtime and package.json matched the earlier installed 0.38.0 exactly; only the writing guide and two design records differ. The final installed browser probe reproduced the recorded JSON exactly. On the pinned [Lume.js 403-page, ten-version corpus](https://github.com/sathvikc/lume-js/tree/d03d08b05336e83635b9eafefc8f39daddde182f), imported using [the existing recipe](../../examples/lume-js-docs/README.md), all 456 default generated file hashes match the earlier installed package at both / and /lume-js/. The three explicitly declared unavailable historical link warnings remain unchanged. All 115 tests and own-site check/build at both / and /lume-docs/ passed (17 pages, three assets).
