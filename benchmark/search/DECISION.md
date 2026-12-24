# Development-only selection

Dev has 16 positive known-answer tasks; 13 find a target, 11 as first
row, and two negatives have zero hits. Two API names ("repeat"
and "computed()") are preceded by a guide section in manifest order;
the API destination is second. Two body/task queries have no result
("localStorage", "Node workers"). "reactivty" is a typo and misses as expected.

Choose only the exact-destination priority experiment, not a body index,
fuzzy engine or invented synonyms. Normalize the destination label as before,
trim, and allow trailing zero-argument parentheses to differ for API names.
For a matching result, prioritize an exact page-title link or exact
section-heading link; leave all other rows in original manifest order.
The candidate is the archived ranking-candidate.js; it does not ship until
confirmation is evaluated. No new rows, links, text, requests or index data.
Empty queries restore the original list, including DOM order. Case remains
NFKC/lowercase literal substring matching. No fuzzy/body-text promise.

Dev candidate moves both observed API targets from row 2 to 1; all other
expected ranks, counts and zero results unchanged. The decision threshold
before confirmation: at least two positive queries reach top 1 that were not
already first, none with a previously judged target in top five loses it,
no decrease in top-1 count, negatives remain zero, counts/links unchanged.
If not, reject. Reordering overhead in a browser is unmeasured. A future
large-corpus test should be required before claiming latency gains.
