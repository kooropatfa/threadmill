---
id: 1705-panel-surface-inside-pr37
area: panel
raised_by: plan-panel
created: 2026-09-09T01:00:00Z
status: confirmed
recommended: confer-keeps-its-hunks
chosen: confer-keeps-its-hunks
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
affects_milestones: [pn1-coord-record-dedup-and-run-identity, pn2-two-rows-are-legible]
artifact: null
cites: ["§3.4", "§4.2"]
cross_area: plan-confer-adapter
supersedes: null
aligns_with: 1804-confer-adapter-panel-confer-js-ownership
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

## Already agreed by the peer area — this decision records the panel side
`plan-confer-adapter` reached the **same** split independently in decision
`1804-confer-adapter-panel-confer-js-ownership` and opened thread
`2026-09-08-2307-plan-confer-adapter-asks-broadcast-panel-confer-host-assertion`. No contention, and
they add one obligation this decision accepts on the panel's behalf:

> #37's only proof of its `panel/confer.js` change is a **text** assertion
> (`conferJs.text.includes("state.mainRole")` plus a negative substring). It never renders a confer
> whose host is not Claude — the §4.5 shape exactly: green about source text, silent about behaviour.

They verified it is gateable today (`/api/confer/list` returns `participants` in frontmatter order,
`threadmill-panel.mjs:1688`/`:1768`; `confer.mjs --open` makes participant zero the opener), and
supplied the fixture: a confer opened `--participants codex,claude` must render **codex** as the main
bubble and **claude** as a foreign-accent reviewer with a `→ review` join marker. Only `pn1` can write
it, because only `pn1` owns `panel-selftest.mjs`.

## Recommendation & assumption (planning proceeds under this)
`confer-keeps-its-hunks`, and **pn1 accepts the behavioural confer-host gate**. pn1's `owns` lists
`panel-selftest.mjs`; its `out_of_scope` says #37's own text assertion arrives as a hunk to accept and
not to rewrite, and its scope carries the one behavioural assertion that replaces it as evidence.
`bin/panel/confer.js` appears in **no** panel milestone's `owns`, and pn2's `out_of_scope` names it.
If `plan-confer-adapter` later prefers to hand the tab over, this flips and pn2 grows one file.
