---
title: Trusted counter example
description: A real local interactive example with a source download and clear boundaries.
---

This page contains a small counter that is enabled by trusted site configuration. Use **Add one** to increment its number and **Reset** to return to zero. The surrounding documentation needs no JavaScript.

[Download the demo source](/_downloads/site/counter.mjs/source.txt), [Lume.js 2.8.0 subset](/_downloads/vendor/lume-js/lume.global.js/source.txt) and [license](/_downloads/vendor/lume-js/LICENSE/source.txt).

## Configure one demo page

Use the downloaded module in your configuration. Save it as `site/counter.mjs` and the downloaded Lume.js subset and license in `vendor/lume-js/`. The module combines the reviewed script and pinned runtime; no browser network request is needed.

```js
import counter from './site/counter.mjs';

export default {
  navigation: [{ title: 'Examples', pages: [
    { file: 'index.md' },
    { file: 'counter.md', trustedDemo: counter }
  ] }]
};
```

An explicit `navigation` must list every Markdown page, so keep your other pages in it; the demo cannot be the home page.

The example uses Lume.js state, a text binding and click handlers. Its `trustedDemo` object contains four required strings (title, markup, stylesheet and script), limited to 1 MiB combined. See the detailed reference for the general configuration contract.

## Boundaries

The generated iframe uses an opaque origin and a hashed inline script with restrictive policies. It is designed for small examples that require no external requests, storage or special browser permissions. It is not a safe way to execute hostile code: self-navigation, messages to the parent and excessive CPU use remain possible.

Only configure your own reviewed code. Do not put uploads, unreviewed snippets or remote HTML into a trusted demo. The Markdown and source download remain useful even when JavaScript is off. Read [safety and limitations](../reference/security.md) before enabling demos.

[Detailed reference on GitHub](https://github.com/sathvikc/lume-docs/blob/main/docs/reference/examples.md).
