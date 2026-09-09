---
id: 1803-confer-adapter-prose-resolver-in-confer-docs
area: confer-adapter
raised_by: plan-confer-adapter
created: 2026-09-09T00:00:00Z
status: confirmed
recommended: apply-their-snippet-else-point-at-policy
chosen: apply-their-snippet-else-point-at-policy
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
affects_milestones: [ca3-confer-docs-truthful]
artifact: .safe/planning/areas/confer-adapter/artifacts/37-verification-inventory.md
options:
  - key: apply-their-snippet-else-point-at-policy
    label: This area edits its own four confer docs, using the snippet `plan-record-location` publishes; if their `safe-resolve.mjs --intent` has not landed, replace the one-liner with a pointer to `references/safe-protocol.md`'s documented rule
    tradeoff: "The four sites are inside this area's prefix (verified: `skills/threadmill-confer/SKILL.md:219` + the three generated mirrors at :220), so nobody else can edit them without breaking glob disjointness — while the *policy* is theirs and must not be re-derived here. The fallback invents nothing: §4.3 records that `safe-protocol.md` already documents the hard-error rule, so pointing at it is strictly better than embedding a resolver the run has classified as defective. Recommended."
  - key: hand-the-four-sites-to-record-location
    label: Give the four confer docs' resolver lines to `plan-record-location` as part of their class fix
    tradeoff: "One agent, one mechanism, one commit — the strongest anti-drift shape, and they own the policy. But it puts a peer area inside this area's files (including three generated mirrors that must be regenerated, not hand-edited), which is exactly the day-one seam the four-area decomposition was built to avoid."
  - key: defer-to-backlog
    label: Leave the four sites alone this run; log them as backlog with `tracked_by:`
    tradeoff: "Smallest blast radius and honest metadata. But it knowingly leaves the *confer* runbook — the one this very planning run executes at P1.5 — telling every future agent to resolve `<SAFE>` with the branch-local silent one-liner the run is repairing everywhere else. Audit §7.2 would close with a documented exception nobody asked for."
---
## Decision
The defective prose resolver `SAFE=$(test -d .safe && echo .safe || (test -d .ledger && echo .ledger
|| echo .safe))` also sits at four sites inside this area. Who fixes them, and with what?

## Why this matters now
Audit §3.6/§7.2 enumerate three sites in `skills/threadmill-parallel-planning/SKILL.md` plus its
mirror. Reproduced here: the same line also lives at `skills/threadmill-confer/SKILL.md:219` and in
all three generated confer mirrors (`t-c`, `t-confer`, `threadmill-c`, line 220) — and, outside every
area's prefix, at `skills/threadmill-parallel-planning/references/planning-safe.md:116`. The audit's
site count is an undercount; #37 leaves this area's four untouched.

## Recommendation & assumption (planning proceeds under this)
`apply-their-snippet-else-point-at-policy`, folded into ca3 (which already owns those five doc
files). Threaded to `plan-record-location` for the canonical snippet, and the thread also reports the
`planning-safe.md:116` site, which belongs to no area's prefix.
