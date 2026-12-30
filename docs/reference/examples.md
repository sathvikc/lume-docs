# Example publishing details

[Reference index](README.md) · [Quick start](../../content/guide/install.md)

## Source downloads and examples

Write an ordinary Markdown page for an example catalog. To let readers download the files used by an example, list the files in your config:

```js
export default {
  downloads: ['examples/hello.py']
}
```

Then link to the file from Markdown:

```md
[Download Python example](/_downloads/examples/hello.py/source.txt)
```

The link works with or without JavaScript and saves the file as `hello.py`. The output URL ends in `source.txt` so the server can serve the exact bytes as plain text rather than execute the original file. Use a static host configured to serve `.txt` as `text/plain` (preferably with `X-Content-Type-Options: nosniff`). The local preview server already does this.

Only explicitly listed UTF-8 text files up to 2 MiB are copied. Keep them outside the Markdown source and generated output; directories, symlinks, hidden paths and ambiguous links are rejected. List only files you intend to make public. The list is empty by default. Watch mode rebuilds when a listed file changes. For versioned sites, declare downloads on the relevant collection and include its entry route in your links (for example, `/next/_downloads/...`).

To show code from the same public source without copying it by hand, use [linked code examples](authoring.md#linked-code-examples). A linked snippet does not create a download URL.

Use regular Markdown navigation and headings for your catalog. Link to a separately hosted runnable demo if you have one. By default, Lume Docs does not execute, embed or bundle example code. Source downloads are not self-contained runnable packages. See [the Lume.js catalog and integrated landing recipe](../../examples/lume-js-docs/README.md) for a pinned real-site example.

### Optional trusted runnable examples

For a reviewed example that needs no network, storage or special browser permissions, add a `trustedDemo` to its existing navigation page. The Markdown page remains the host, with a description and source links you write yourself. No Markdown setting can enable this.

The self-site's [counter module](https://github.com/sathvikc/lume-docs/blob/main/site/counter.mjs) is a complete example using the pinned Lume.js runtime. To use it, preserve the relative vendor path and configure:

```js
import counter from './site/counter.mjs';

export default {
  navigation: [{ title: 'Examples', pages: [
    { file: 'index.md' },
    { file: 'example.md', route: '/examples/hello/', trustedDemo: counter }
  ] }]
};
```

List your other pages too: an explicit `navigation` must include every Markdown file.

All four strings are required and their combined JSON representation is limited to 1 MiB. Supply only code that you trust enough to ship in your own site. A sandboxed `srcdoc` iframe has an opaque origin and hashed inline script; there is no independently served executable child file. The frame needs no external requests. The generated policies deny resource fetches and forms; storage and parent access are unavailable. This is **not** isolation for hostile code: self-navigation, messages to the parent and excessive CPU use remain possible. The markup checks catch common mistakes, not malicious HTML. Never pass uploads, remote HTML, arbitrary snippets or unreviewed code. This is not a bundler, and no automatic installation occurs.

The page cannot be the root route. Its restrictive policy also disallows external media, fonts and custom runtime scripts on that page; use a normal page when you need those. Keep the Markdown and inert downloads useful with JavaScript off. See the [two pinned Lume.js examples](../../examples/lume-js-docs/README.md#optional-integrated-runnable-examples).
