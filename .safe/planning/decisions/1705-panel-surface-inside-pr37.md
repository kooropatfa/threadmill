---
id: 1705-panel-surface-inside-pr37
area: panel
raised_by: plan-panel
created: 2026-09-09T01:00:00Z
status: to-confirm
recommended: confer-keeps-its-hunks
affects_milestones: [pn1-coord-record-dedup-and-run-identity, pn2-two-rows-are-legible]
artifact: null
cites: ["§3.4", "§4.2"]
cross_area: plan-confer-adapter
options:
  - key: confer-keeps-its-hunks
    label: the panel area does not claim bin/panel/confer.js; pn1 owns panel-selftest.mjs and accepts #37's single assertion as an incoming hunk via thread
    tradeoff: keeps #37's authorship intact, keeps the confer feature reviewable as one change, and follows this repo's own precedent (rg2 owned only dashboard.js and threaded its assertions into rg1's harness); costs pn1 one merge it must not rewrite; recommended
  - key: panel-claims-both
    label: the panel area takes bin/panel/confer.js and the harness assertion; confer-adapter threads its UI change to pn1/pn2
    tradeoff: makes the owns map literal, and puts a hand-off in the middle of every #37 iteration for a file #37 authored — the confer-adapter area cannot then verify its own tab
---
## Decision
Two files in the panel area's owns prefix are edited by #37, which belongs to `confer-adapter`. Who owns them?

## Why this matters now
Verified with `git diff gh/main..gh/codex/confer-claude-cli --stat`: #37 touches 13 files, two of
them inside this area's stated primary prefix —
`skills/threadmill/bin/panel/confer.js` (host-neutral role derivation in the Confer tab) and
`skills/threadmill/bin/panel-selftest.mjs` (one added assertion: the tab derives the main model from
participant zero). Left unstated, either the panel area silently claims a file #37 authored, or two
milestones own `panel-selftest.mjs` and the sanity gate's disjointness check fails.

Audit §4.2 confirms these are not conflicts — #37∩#43 auto-merge on `panel-selftest.mjs`, and #39
does not touch it — so this is purely an ownership statement, not a merge problem.

## Recommendation & assumption (planning proceeds under this)
`confer-keeps-its-hunks`. pn1's `owns` lists `panel-selftest.mjs`; its `out_of_scope` says #37's
assertion arrives as a hunk to accept, not to rewrite. `bin/panel/confer.js` appears in **no** panel
milestone's `owns`, and pn2's `out_of_scope` names it explicitly. Threaded to `plan-confer-adapter` as
`panel-surface-in-pr37`; if they would rather hand the tab over, this flips and pn2 grows one file.
