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
| `search: 'body-words'` | Body search with optional language-aware fallbacks. |

This site opts into body search, so you can try the real feature from the Search link in the header.

If readers need help finding a page, turn on title and heading search. Enable body search only when readers need to find words inside the pages.

## Title and heading search

The search page lists all indexed links, even without JavaScript. Type words to filter them.

It matches literal words without regard to case. Exact title/heading matches appear first (API parentheses are optional); remaining results keep reading order. Clear restores the list.

## Return to your search

Open a result and use the browser's Back button to return to the same query and results. Lume Docs saves the query only when you follow a result in the same tab; Clear or editing removes that saved query. A new search starts with the full list.

The query stays in the browser's history entry, never in the URL or a request. It is not a shareable search link, and browsers may retain history locally.

## Body search

Body mode adds sanitized prose to the search page. All terms must match one block (paragraph, list item or table row). Title/heading results stay first, then shorter matching prose blocks.

Inline code is included; fenced code, image attributes and demos are not. Results link to real pages or sections. No typo correction, fuzzy matching or semantic search.

Body mode increases search-page size. The search page loads a local Lume.js runtime and the selected search script. There is no hosted index or query request, and search itself adds no script to reading pages.

## Search without spaces

For Japanese or Chinese documentation, set `lang: 'ja'` (or `'zh-CN'`) and `search: 'body-words'`. If the literal search finds nothing, a compatible browser tries word segments instead. For example, `Cargoプロジェクト作成` can find `Cargoでプロジェクトを作成する`. Existing matches keep their original order.

## Arabic pronunciation marks

For Arabic documentation, set `lang: 'ar'` and the same word mode. If an ordinary search finds nothing, it also tries matching without optional Arabic pronunciation marks, so an unmarked query can find marked prose. Existing matches remain unchanged; letters such as hamza are not folded.

Older browsers without word segmentation retain literal lookup and the Arabic mark retry. This is not translation, stemming or fuzzy search. Japanese, Chinese and Arabic are the measured languages; results vary with browser language data and source text.

## Version scope and limits

Search covers the current collection. Override its mode if needed. More than 20,000 entries or 4 MiB of link markup fails the build instead of hiding results.

The search page is not indexed by public search engines and the index contents are public. Do not include sensitive material in published docs.

## Which mode should I use?

Start with title search; use body search if readers need to find task-oriented prose beyond headings. For large collections, measure the search-page transfer and decide if the extra coverage is worth it. The whole selected collection's link list loads at once, so very large searches can slow down even below the build limit. A prose index can exceed the size cap with fewer pages than title search. Split genuinely separate documentation scopes rather than relying on a large single index. The [large-site browser study](https://github.com/sathvikc/lume-docs/tree/evolution/lume-docs/benchmark/search-scale) measures this tradeoff.

[Detailed reference on GitHub](https://github.com/sathvikc/lume-docs/blob/evolution/lume-docs/docs/reference/search.md).
