---
id: 1903-workflow-contract-aggregate-test-command
area: workflow-contract
raised_by: plan-workflow-contract
created: 2026-09-09T00:00:00Z
status: confirmed
recommended: aggregate-bin-with-exit-2
chosen: aggregate-bin-with-exit-2
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
affects_milestones: [wc2, wc4]
artifact: areas/workflow-contract/artifacts/test-surface-measured.md
options:
  - key: aggregate-bin-with-exit-2
    label: "A new `skills/threadmill/bin/selftest.mjs` that runs every shipped harness, never short-circuits, prints one summary, and exits 0 / 1 (an assertion failed) / 2 (a harness could not run); `field.yml` names it"
    tradeoff: "Fixes what §4.4 actually measured — three agents concluded 'no test suite' from what they read — by making one command the whole answer, and it reaches the two harnesses nothing invokes (`panel-config --selftest`, `scr-audit --selftest`). The exit-2 tier is load-bearing, not polish: `panel-selftest.mjs` needs a bindable local port and reports a refused bind as `FAIL` + exit 1 (measured), so without it the aggregate reads red in every environment that will not give it a port and a peasant is told the panel regressed. Cost: a new bin outside this area's stated owns prefix. Recommended."
  - key: shell-oneliner-in-field-yml
    label: "`field.yml project.stack.test: \"node …/safe-selftest.mjs && node …/panel-selftest.mjs\"`"
    tradeoff: "Zero new code, lands in one line. But `&&` short-circuits, and the first harness is the 55-second one, so one failure hides the state of everything after it; it still omits the two orphan harnesses; and it has no way to express 'could not run'. It annotates the discoverability defect instead of ending it — the same objection the confer raised against a §7.8 note."
  - key: discoverability-note-only
    label: "Document both harnesses prominently in `field-yml-schema.md` and the SKILL, leave `field.yml` naming one"
    tradeoff: "Cheapest and touches only prose this area already owns. Explicitly rejected by the confer: '§7.8 therefore needs an aggregate test command, not a discoverability note.' Three agents already read the docs that exist."
---
## Decision
`field.yml:30` names one harness; the repo ships **four** (measured: 91 + 41 + 22 + 34 assertions,
~58 s total, two of them invoked by nothing anywhere in the repo). What form does the fix take, and
what is the command's exit contract?

## Why this matters now
`wc4` builds it and `wc2` writes the generic rule the schema doc states, so both need the shape before
they start. The exit contract in particular cannot be retrofitted: a gate that already treats 1 as
"tests failed" will keep reading a refused port as a regression.

## Recommendation & assumption (planning proceeds under this)
`aggregate-bin-with-exit-2`.

**Two ownership flags this decision also settles**, both outside this area's stated owns prefix and
therefore raised rather than claimed:

1. **`skills/threadmill/bin/selftest.mjs` (new)** — no area's owns hint covers it. Recommended: `wc4`
   owns it, because the area that must make the harnesses discoverable is the one that knows what
   running them costs.
2. **`field.yml`** — this repo's own live profile, in no area's owns hint. #37 already edits it for a
   one-word comment (audit §3.4) and `plan-confer-adapter`'s decision 1801 covers that touch.
   Recommended: `wc4` owns the single `project.stack.test` line and nothing else in the file; threaded
   to `plan-confer-adapter` so the two touches do not collide.

**The generic half stays with the schema doc (`wc2`), the repo-specific half with `wc4`.** `wc2` writes
the rule — *`project.stack.test` names ONE command that runs every harness the repo ships; a harness
that cannot run must exit 2, never 1* — which needs no knowledge of this repo's bin path. `wc4` creates
the runner and points `field.yml:30` at it.

**Not in scope for either:** fixing `panel-selftest.mjs`'s own exit-code collapse. That file is
`plan-panel`'s; threaded there. The aggregate must produce an honest `2` even while a component
harness hands it a `1`, which it can do by matching the harness's own "could not start … on any
ephemeral port" startup failure ahead of its assertion output.
