# Preserve moved-page bookmarks without JavaScript

[Navigation and old bookmarks](navigation.md) · [Release promotion](../../content/guide/versions.md#promote-a-release-without-losing-bookmarks)

A static HTML redirect can send readers to a moved page, but its meta refresh cannot reliably carry an incoming heading bookmark. A real same-origin HTTP redirect can. You can convert the generated `redirects.json` into host rules without maintaining a second route map.

## Export exact host rules after building

For example, configure `redirects: { '/old-usage/': '/usage/' }` or explicitly target a checked heading as described in [navigation](navigation.md). Build your site, then run the optional recipe from an installed Lume Docs development package:

```sh
npx lume-docs check
npx lume-docs build
node node_modules/lume-docs/examples/http-redirects/export.mjs dist-docs / cloudflare-pages
```

Expected rule:

```text
/old-usage/ /usage/ 302
```

The command only prints rules; it does not edit the site or deploy anything. Review the complete output, then save it as `_redirects` at your host's publish root. If you already have that file, reconcile the rules rather than overwrite it. Re-export after each successful build; a rebuild replaces the generated site. Test with temporary 302 redirects first. To export permanent 301 rules after testing, append `301` to the command.

For Netlify, replace `cloudflare-pages` with `netlify`. The generated rule is `/old-usage/ /usage/ 302!`: the force marker makes the rule win over the existing static HTML fallback.

Use the actual build base as the second argument. For a site built at `/project/`, the source and target of the generated rule become `/project/old-usage/` and `/project/usage/`. The generated site files do not contain an extra base directory. If your host serves from the domain root, stage those files in its `project/` directory and place `_redirects` beside that directory at the publish root.

The recipe uses the site's checked redirect map and page manifest, not Markdown or inferred replacements. The generated map has **unprefixed source keys but already base-prefixed targets**. Only the source gets the additional base. Invalid paths, missing targets, live sources, chains, loops and mismatched generated fallback files are rejected. The recipe is read-only and expects a trusted, completed Lume Docs build (0.35.0 or later); do not hand-edit the generated manifest or use this as a general-purpose redirect-file parser. Exact directory routes only: no wildcards, external targets or query-based matching. A Cloudflare Pages export also enforces its documented static-rule and line-length limits.

## Choose a host that can issue actual redirects

| Host | What to do |
| --- | --- |
| Cloudflare Pages | Put the exported `_redirects` in the static publish root. Static rules take priority over existing assets. These rules do not apply when Pages Functions handle the route. |
| Netlify | Put the exported `_redirects` in the publish root. The force marker is needed because Lume Docs deliberately preserves each fallback file. |
| GitHub Pages or an ordinary file-only host | Keep the existing HTML redirect and heading aliases. Do not expect an uploaded `_redirects` file to become HTTP redirect rules. Keep the old page itself if retaining incoming fragments without JavaScript is essential. |

[Cloudflare Pages redirects](https://developers.cloudflare.com/pages/configuration/redirects/) · [Netlify redirect options](https://docs.netlify.com/manage/routing/redirects/redirect-options/) · [GitHub Pages static hosting](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)

Confirm that your published host responds with a 3xx status and a local `Location` header, not a 200 HTML page or a rewrite. Check slash behavior and competing host rules, keeping static fallbacks for other hosts. This recipe does not configure or verify your production host.

## What happens to fragments and queries?

In [RFC 9110 §10.2.2](https://www.rfc-editor.org/rfc/rfc9110.html#section-10.2.2), a browser inherits the original fragment when an HTTP redirect's `Location` has no fragment. Thus `/old-usage/#install` can reach `/usage/#install`. Keep that ID in the destination, using [heading aliases](navigation.md#preserve-old-and-current-heading-fragments-together) when it changed. If a destination explicitly includes a fragment such as `/usage/#start`, it overrides the incoming one. This is deliberate HTTP behavior; an ordinary static HTML redirect with JavaScript enabled may instead prefer the incoming fragment.

The fragment never reaches the HTTP server, so a server rule cannot match different incoming fragments to different targets. Do not forward sensitive fragments across origins. The recipe only emits same-origin paths.

Queries are separate from fragments. Our local HTTP test explicitly copies the request query to its destination; HTTP fragment inheritance does not guarantee query forwarding. Netlify documents query passthrough for 301/302. Cloudflare Pages documents destination queries and fragments but does not specify incoming-query passthrough in that guide. The Netlify guide does not explicitly describe fixed destination fragments. Verify those cases on the actual host rather than assuming them from this local test. The existing HTML fallback does not promise to carry queries.

## Local evidence and limits

The [browser proof](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/benchmark/http-redirects/README.md) uses the actual pinned Lume.js v2.7-to-v2.8 release promotion and installed package. It compares the static fallback with an ordinary local HTTP server returning the emitted rules, with JavaScript disabled. It also exercises renamed heading aliases and an explicitly fixed fragment. This is local browser and header evidence; no Cloudflare, Netlify or GitHub Pages site was deployed or measured.
