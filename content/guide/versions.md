---
title: Documentation versions
description: Keep stable release docs and the next version separate.
---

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

The version picker links to the equivalent source file in another version, or to that version's introduction if missing. It works without JavaScript. Search is scoped to the current collection.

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
