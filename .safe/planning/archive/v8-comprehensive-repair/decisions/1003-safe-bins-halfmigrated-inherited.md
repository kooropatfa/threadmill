---
id: 1003-safe-bins-halfmigrated-inherited
area: safe-bins
raised_by: plan-safe-bins
created: 2026-07-11T00:50:00Z
status: confirmed
recommended: keep-die-defer
chosen: keep-die-defer
confirmed_by: marek
confirmed_at: 2026-07-11T03:22:49Z
affects_milestones: [rb2-ownership-classifier]
artifact: null
options:
  - key: keep-die-defer
    label: Keep the half-migrated hard die; SAFE_WORKTREE (PR #21) is the escape hatch; defer both-dirs auto-resolution to the safe backlog
    tradeoff: matches the LOCKED consensus scope exactly; the operator resolves rare both-dirs cases manually; recommended
  - key: classify-both
    label: Classify .safe and .ledger independently; if exactly one is INHERITED, archive its record in place and continue with the other
    tradeoff: rescues the case automatically but exceeds the locked consensus, complicates the resolver invariant ("archived dir still present"), and D2 makes .ledger a hard error soon anyway
---
## Decision
When BOTH `.safe/` and `.ledger/` exist in the resolved root and the classifier would call one of them INHERITED, does bootstrap auto-resolve or keep today's half-migrated die?

## Why this matters now
rb2's out_of_scope needs this pinned. The run's own worktree exhibits the exact state: an inherited `.ledger/` (run `v9-panel-safe-context`, `base_branch: traktor-v7-smooth-chat-rebrand`, 19 ghost agents) beside the fresh `.safe/` on `repair/comprehensive` — tempting to auto-fix, but the confer consensus locked archival to the single-dir detect-on-read path only.

## Recommendation & assumption (planning proceeds under this)
`keep-die-defer`. rb2 implements classification within the single resolved dir only; on confirm-defer this becomes a `<SAFE>/backlog/` ticket (area F's ticket format).
