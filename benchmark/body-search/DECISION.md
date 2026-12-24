# Development-only decision

Keep the single bounded experimental candidate: all query terms must occur within one prose block, using the existing normalized substring semantics; no stemming/fuzzy matching. Existing visible title/heading matches retain original exact-name ranking and precede new matches. Body matches order by shortest matching block then reading order. Exclude preformatted blocks, script/style/template/iframe and image attributes; inline code text is searchable. Blocks attach to a section heading, or page row before the first heading. No index fetch or CSP relaxation.

Development: source-derived v2.8 current release + archived releases and the six-page SSR example. Body hits improve multiple missing judged destinations; all prior visible judged top-five results preserved, no new negative results. Candidate HTML worst incremental gzip approximately 58 KiB, within predeclared 64 KiB cap. Freeze this exact candidate before confirmation; no adjustment after confirmation.
