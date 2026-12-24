# Search investigation protocol

Freeze the task queries before executing any generated search list or client.
The source for target selection is Markdown and the reading manifest at the
pinned Lume.js revisions used by the existing ten-version adoption recipe.
There are no private logs. These are manually authored representative tasks,
not measured user demand. Source paths map directly to the importer routes.

Each target is a path relative to the explicitly selected collection and,
where specified, an exact source heading text. Alternative relevant targets
are accepted. Page tasks accept any heading on the page; specified section
tasks accept only that heading (not the page title). Relevance is a
predeclared known-answer task, not exhaustive judgments of irrelevant pages.
Measure first matching row (top 1/3/5 and reciprocal rank), no-result rate,
negative exact zero, and matching-row count. Treat typos as exploratory:
literal search is not documented to support them. Do not claim full-text
relevance or human search behavior. Keep a dev/confirmation split: only dev
outputs may influence a candidate. Run confirmation once after the decision.
A candidate must address a dev-observed gap, produce nontrivial heldout gains,
lose no judged relevant top-five results, preserve negatives, collection
scope, fallback list, link destinations, output safety and no dependencies;
if not, keep version unchanged and document evidence. No guessing a result.
Measure byte/gzip sizes of generated list and client separately and Node-based
filter execution only, not browser paint, transfer time or real device latency.
No runtime or index changes absent evidence. No external queries or deployment.
