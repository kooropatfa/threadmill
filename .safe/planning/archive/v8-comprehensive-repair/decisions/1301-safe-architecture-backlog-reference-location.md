---
id: 1301-safe-architecture-backlog-reference-location
area: safe-architecture
raised_by: plan-safe-architecture
created: 2026-07-11T02:00:00Z
status: confirmed
recommended: new-file
chosen: new-file
confirmed_by: marek
confirmed_at: 2026-07-11T03:22:49Z
affects_milestones: [rf2]
artifact: areas/safe-architecture/artifacts/safe-architecture-assessment.md
options:
  - key: new-file
    label: New skills/threadmill/references/backlog.md
    tradeoff: born safe-named, zero collision with D's rename/purge sweep, one canonical doc; adds one more reference file; recommended
  - key: protocol-section
    label: Section inside the renamed safe-protocol.md
    tradeoff: fewer files; but couples rf2 to D1's rename timing and puts F-content inside D's primary-owned file (owns-glob clash)
---
## Decision
Where does the formalized backlog contract (§7.3) live — a new `references/backlog.md`, or a
section of the renamed `safe-protocol.md`?

## Why this matters now
rf2's owns and D's rename/purge owns must stay disjoint; the brief mandates coordinating this name
with Area D before rf2 is dispatched.

## Recommendation & assumption (planning proceeds under this)
New file `skills/threadmill/references/backlog.md`. rf2 is scoped assuming it; `safe-protocol.md`
and `remediation.md` get one-line pointers only (the remediation pointer inside rf2, the protocol
pointer via D's sweep or a thread). Thread to plan-ledger-purge sent.
