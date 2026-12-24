---
title: Local search
description: Choose title search or optional local body-text search.
---

Search is optional. Choose the smallest mode that meets your docs' needs:

| Config | Behavior |
| --- | --- |
| `search: false` | No generated search page or search link (default). |
| `search: true` | Small local title and heading search. |
| `search: 'body'` | Title, heading and selected visible prose search. |

This site opts into body search, so you can try the real feature from the Search link in the header.

## Title and heading search

The index is a static list of links. With JavaScript disabled, readers can browse the full list and follow its links. With JavaScript enabled, type words to filter the list.

Terms are matched literally, normalized and case-insensitive. Exact titles and headings appear first; other matches keep their reading order. A final empty pair of parentheses on API names is optional for exact priority. Clear restores the original order.

## Body search

Body search adds text from sanitized article blocks to the separate search page itself. All terms need to appear in the same indexed block (for example a paragraph, list item or table row), not across unrelated sections. Title and heading matches retain priority; body matches are ordered by the shortest matching block.

Inline code is searchable, but fenced code, image attributes and embedded demos are excluded. The search still links to an existing document or section. It is not exhaustive code search, typo correction, an AI search engine or fuzzy matching.

There is no separate fetch, hosted index, dependency or relaxed content security policy. The trade-off is a larger search page. In both modes, normal reading pages stay script-free.

## Version scope and limits

With versioned collections, the search page only contains the current collection's pages. Override the site's search mode per collection if necessary. A collection with more than 20,000 index entries or 4 MiB of generated link markup fails rather than silently omitting results.

The search page is not indexed by public search engines and the index contents are public. Do not include sensitive material in published docs.

## Which mode should I use?

Start with title search; use body search if readers need to find task-oriented prose beyond headings. For large collections, measure the search-page transfer and decide if the extra coverage is worth it. The [reproducible body-search study](https://github.com/sathvikc/lume-docs/tree/evolution/lume-docs/benchmark/body-search) records exact query results and the measured payload increase; browser rendering/performance was not verified by that study.
