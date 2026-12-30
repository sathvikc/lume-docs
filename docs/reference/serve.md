# Optional request-time local server

Use `npx lume-docs serve [port]` or the public `serve(config, cwd, { port })` API. Default port 4173; zero chooses a free port. The supplied config and source rules are the same as static build. No prior build or public host setting is required.

## One validated generation

Starting the server validates the site and keeps the content and shared files in memory. Lume SSR renders ordinary reading pages when you open them. The server does not write or read a built site. It never runs your config again or reads a source file in response to a request.

Restart after editing; this mode does not watch files. For live local editing, use [watched preview](../../content/guide/preview.md#edit-with-watched-preview).

## Optional selected startup prerender

To render selected reading pages before the server starts:

```js
const site = await serve(config, cwd, {
  port: 0,
  prerender: ['/docs/', '/docs/2.7/'],
});
```

Use the generated routes without your deployment base, including the final slash. Unknown routes, duplicates, redirects, search pages and wildcards are errors. Other pages still render on request.

Prerendering can avoid repeated layout work for these pages. It uses extra memory and startup time and does not write files. Restart to refresh the content. With no list (including the CLI default), all pages render on request.

Static build/preview remain independent. Their output bytes, ownership and watch behavior are unchanged. Reading markup and optional Lume.js UI are the same; this mode adds no client script.

## HTTP contract

- Listen only on IPv4 loopback (127.0.0.1); admit exact localhost/127.0.0.1 Host with the selected port. No public bind or reverse-proxy trust option. Port validation and bind errors reject before returning a handle.
- GET and HEAD only. HEAD returns the same metadata/length as GET, no body; it computes the unselected reading layout too. Other methods return 405 with Allow: GET, HEAD. GET/HEAD with a nonempty request body are rejected with 400.
- Match configured base literally. Decode the remaining path once, validate every ASCII output segment, and match only exact known generated files or their directory routes. Slashless directories and explicit index.html resolve like static preview; no case folding. Reject encoded separators, dot/hidden segments, malformed escapes, wrong bases and invalid Host; URI target length is bounded. Valid missing paths use the generated fixed 404 page, with HTTP 404. Invalid paths use a short generic 404 without reflected input. An internal response failure returns a generic 500, not a source path or exception text.
- Preserve the existing generated HTML redirects (including the prior no-JS bookmark limitation). This is not implementation of the separate host HTTP redirect recipe. Canonical and alternate URLs use validated site configuration, never request headers. Query strings, Cookie, Authorization and forwarded headers do not change the public content.
- Return appropriate existing HTML/CSS/script/text/image/PDF MIME types, nosniff, exact Content-Length, and private/no-store. The generated page-specific CSP remains in HTML, including the trusted-demo and search policies. Generic error pages carry a restrictive CSP too. No compression, automatic response cache, conditional requests, streaming or external-data fetches are added. The conservative cache directive follows [RFC 9111](https://www.rfc-editor.org/rfc/rfc9111.html); HEAD and 405 behavior follow [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110.html).
- The API handle has url, pages, assets, optional unavailableLinks and close(). Explicit close is idempotent, closes listening and remaining connections and clears the generation. Synchronous layout cannot be canceled midway; closed connections are checked before/after rendering. This is not an adversarial filesystem sandbox or a server for untrusted project files.

Use static file hosting for public immutable documentation. This local adapter is a first request-time delivery option, not an established performance upgrade, public production service, TLS/authentication boundary or deployment tool. Private content, edge/runtime adapters, build-time hybrid artifacts and revalidation need separate validated designs. See the [rendering-mode research](https://github.com/sathvikc/lume-docs/blob/main/docs/design/RENDERING-MODES.md) and [adoption evidence](https://github.com/sathvikc/lume-docs/blob/main/docs/design/ADOPTERS.md).
