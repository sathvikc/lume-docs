---
title: Trusted counter example
description: A real local interactive example with a source download and clear boundaries.
---

This page contains a small counter that is enabled by trusted site configuration. Use **Add one** to increment its number and **Reset** to return to zero. The surrounding documentation needs no JavaScript.

[Download the exact demo source](/_downloads/site/counter.mjs/source.txt).

## Configure one demo page

Add a `trustedDemo` object to an existing navigation page (not the root). For example:

```js
{
  file: 'counter.md',
  trustedDemo: {
    title: 'Counter',
    markup: '<button type="button" id="count">0</button>',
    stylesheet: 'button { font: inherit; }',
    script: 'let n = 0; const b = document.querySelector("#count"); b.onclick = () => { b.textContent = ++n; };'
  }
}
```

All four strings are required; their combined JSON representation is limited to 1 MiB. This site imports its reviewed object from the module linked above. There is no extra build step, dependency or library inside the example.

## Boundaries

The generated iframe uses an opaque origin and a hashed inline script with restrictive policies. It is designed for small examples that require no external requests, storage or special browser permissions. It is not a safe way to execute hostile code: self-navigation, messages to the parent and excessive CPU use remain possible.

Only configure your own reviewed code. Do not put uploads, unreviewed snippets or remote HTML into a trusted demo. The Markdown and source download remain useful even when JavaScript is off. Read [safety and limitations](../reference/security.md) before enabling demos.

[Detailed reference on GitHub](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/docs/reference/examples.md).
