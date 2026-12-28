---
title: Documentation versions
description: Keep stable release docs and the next version separate.
---

Keep a single set of docs until readers need instructions for more than one release. Then make one collection per release. Give each a URL that can stay the same after the next release.

## Add collections

Build multiple source snapshots into one static site using `collections`. Each collection has its own directory, route prefix and label. Source directories must be separate.

```js
export default {
  title: 'My package',
  entry: '/docs/',
  search: true,
  collections: [
    {
      label: '2.0 (latest)',
      source: 'content/v2',
      entry: '/docs/'
    },
    {
      label: '1.0',
      source: 'content/v1',
      entry: '/docs/1.0/',
      noindex: true
    }
  ]
};
```

Each directory needs an `index.md` or an explicitly mapped entry page. Put documentation for each version in its directory; relative links stay in that version. A site route beginning with `/` can point across collections if the target exists.

By default, the version picker links to the equivalent source file in another version, or to that version's introduction if missing. It works without JavaScript. The list opens in the page so it does not cover links or keyboard focus. Use Enter or Space on the version summary to open or close it. Search is scoped to the current collection.

## Promote a release without losing bookmarks

Before changing collections, keep the previous generated site outside the new
output directory. Its `manifest.json` lists documentation routes and section
headings; `redirects.json`, when present, lists directory redirects. Neither
file is a complete inventory of rendered IDs (including aliases and title
anchors), so check the generated HTML for those too.

For a release that retires its preview at `/docs/next/` (rather than keeping
it for the next development cycle):

1. Archive the old stable sources at their versioned path. Put the new
   release at `/docs/`.
2. Compare the old and new navigation. For each retired preview page,
   identify its actual counterpart in the released collection. Do not
   redirect a missing or ambiguous topic to the introduction.
3. Add explicit redirects for retired routes. For example, after reviewing
   both pages:

   ```js
   redirects: {
     '/docs/next/': '/docs/',
     '/docs/next/guides/installation/': '/docs/guides/installation/'
   }
   ```

4. Compare the old article IDs with the destination HTML, including existing
   aliases. Use [heading aliases](navigation.md#keep-old-heading-bookmarks)
   for deliberate heading renames after confirming their meaning.
5. Run `check` and `build` at your deployment base. Test actual old URLs,
   including fragments; keep existing redirects and check they still land
   correctly. A successful build alone cannot detect a URL removed from the
   previous site.

The unversioned latest and next paths are moving targets. Use immutable
version-specific paths for references to a particular release. A redirect
cannot reserve a route that a future collection uses as a real page.

A directory redirect forwards incoming fragments with JavaScript enabled.
Without it, the redirect page offers a link and a meta refresh to the new
page, but does not guarantee preservation of the incoming fragment. Use the [optional HTTP redirect recipe](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/docs/reference/http-redirects.md) on hosts supporting real redirects, or keep the old page at its existing route when no-JavaScript fragment continuity is required. A redirect does not change version-picker matching. To keep readers on a renamed topic across versions, add an explicit correspondence.

The [Lume.js release-promotion verifier](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/examples/lume-js-docs/verify-promotion.mjs)
reproduces an actual v2.7-to-v2.8 transition with 47 retired preview pages.
It demonstrates an opt-in release workflow with the existing configuration,
not an automatic release or source rewrite.

## Keep a renamed topic connected

When the same topic has a different source file path in another version, list its generated page routes together in `versionTopics`:

```js
versionTopics: [
  ['/docs/api/addons/isReactive/', '/docs/2.2/api/core/isReactive/']
]
```

Use exact routes without the deployment base, one page per versioned collection and one language per group. List every version that should keep this topic connected. A missing group member still links to that version's introduction; other ungrouped topics continue to match source filenames unless that would enter an explicitly grouped topic. Redirects, search pages and title guessing are not used. Without this option, the version picker is unchanged.

## Site-wide pages

A shared release catalogue may have its own collection:

```js
{
  label: 'Release catalogue',
  source: 'content/releases',
  entry: '/versions/',
  versioned: false,
  search: false
}
```

Use it alongside at least one other collection. These pages build normally but do not appear in the documentation version chooser. They can be linked in the site header.

## Let readers follow releases

If your public GitHub repository publishes releases, link to its existing Atom feed instead of maintaining a second changelog feed. Replace the repository URL with your own and confirm it returns an Atom feed:

```js
theme: {
  links: [
    { text: 'Release feed', href: 'https://github.com/owner/project/releases.atom' }
  ]
}
```

Readers can subscribe using their feed reader. Collection-specific theme links can point to different repositories. Lume Docs adds an ordinary link; it does not fetch the feed, send notifications, or create RSS/Atom XML. The repository feed may include prereleases or multiple packages and does not cover docs-only edits without a release.

## Pinned source rather than a guessed snapshot

When importing a repository's existing docs, record the exact commit for each release with `githubSource`. Keep its source layout and verify links. Create a next collection only when you actually have an unreleased version distinct from the latest release.

A missing link in historical docs still fails by default. For an audited unavailable link, use the explicit pinned exception described in [migration](migration.md). Older versions can set `noindex: true` and remain readable; it is not access control.

The [real Lume.js adoption examples](https://github.com/sathvikc/lume-docs/tree/evolution/lume-docs/examples/lume-js-docs) build independently pinned versions. The current-release smoke fixture and older reproducible benchmark are intentionally separate.

[Detailed reference on GitHub](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/docs/reference/navigation.md).
