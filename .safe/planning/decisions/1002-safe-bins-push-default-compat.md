---
id: 1002-safe-bins-push-default-compat
area: safe-bins
raised_by: plan-safe-bins
created: 2026-07-11T00:45:00Z
status: confirmed
recommended: absent-preserves-today
chosen: absent-preserves-today
confirmed_by: marek
confirmed_at: 2026-07-11T03:22:49Z
affects_milestones: [rb4-safe-push-impl, rb5-selftest-coverage]
artifact: null
options:
  - key: absent-preserves-today
    label: Knob absent → today's behavior unchanged (fetch+push, hard-fail after bounded retries); safe.push:on → push with fail-SOFT network; safe.push:off → commit-local-only, skip fetch/push with a one-line notice
    tradeoff: zero silent behavior change for existing runs and the 63-case selftest fixture (which pins push-to-remote semantics); recommended
  - key: absent-means-off
    label: Knob absent → local-only (matches the §7.2 reading "today: local-only")
    tradeoff: silently changes every existing remote-backed deployment and breaks ~60 selftest cases unless they all set the knob
  - key: absent-means-on-soft
    label: Knob absent → push with fail-SOFT
    tradeoff: softens today's hard-fail without anyone opting in; masks real remote misconfiguration
---
## Decision
What does safe-write.mjs do when `safe.push` is ABSENT from field.yml — the backward-compatibility default the implementation must hard-code before F's knob exists in any deployed field.yml?

## Why this matters now
rb4 cannot restructure the push tail of safe-write.mjs (pushWithRetry l.466-476 hard-dies; the I3 loop l.1233-1257 pushes unconditionally) without a defined absent-knob stance; rb5's push cases pin whichever stance is chosen. Field observation feeding this: the current run's own record is committed with PLAIN git (spec §10.5) because a run branch with no remote counterpart makes today's always-push safe-write unusable — `safe.push: off` is the fix for exactly that, and it should be explicit, not a silent new default.

## Recommendation & assumption (planning proceeds under this)
`absent-preserves-today`. Shared with area F's design milestone — if F's confirmed design specifies a different default, F's design supersedes this recommendation and rb4/rb5 follow it (the orchestrator reconciles at synthesis; the confer-LOCKED conflict path is unaffected either way).

**RESOLVED at the plan finisher (2026-07-13): the supersession clause FIRED.** Decision 1302 (F's design, confirmed the same day) pins `safe: { push: false }` absent-means-off — a different default than this recommendation. Per the clause above, 1302 governs: rb4 hard-codes absent = off; rb5's existing remote-backed fixtures set `safe.push: on` explicitly (the ~60-case breakage this decision guarded against is contained inside rb5's own fixture updates, which rb5 owns anyway). Milestones cite BOTH ids: 1002 for the supersession trail, 1302 for the operative default.
