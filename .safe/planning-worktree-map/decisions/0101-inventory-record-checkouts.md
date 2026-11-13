---
id: 0101-inventory-record-checkouts
area: inventory
raised_by: plan-inventory
created: 2026-11-13T21:22:00Z
status: to-confirm
recommended: offer-old
chosen: null
confirmed_by: null
confirmed_at: null
affects_milestones: [inv2]
artifact: areas/inventory/artifacts/inventory-contract.md
options:
  - key: offer-old
    label: Tickable after a month of silence
    tradeoff: old records can be parked from the map (up to 11.9 GB in familyhub today), younger ones are only shown with their size; recommended
  - key: show-only
    label: Shown, never tickable
    tradeoff: the map only reports size by age; records are parked solely by the end-of-run cleanup, so the 18.5 GB already on disk stays until you do it by hand
  - key: offer-all
    label: Treated like any other worktree
    tradeoff: tickable after three quiet days (up to 18.5 GB); a run that is merely on hold may see its record folder offered
---
## Decision
May the map let you tick old safe-record folders for parking, or should it only show how much
space they take?

## Why this matters now
You said about old records: delete, then "or not", then "show how much space they take". In
familyhub 50 of 91 worktrees are record folders, 18.5 GB; 31 of them are older than a month,
11.9 GB. Parking is not deleting: it removes the folder only, the record stays on its branch in
the repo, uncommitted and git-ignored files are saved first, and `unpark` brings the folder back.
The map never parks anything by itself; this only decides whether the checkbox exists.

## Recommendation & assumption (planning proceeds under this)
`offer-old`. A record folder untouched for 30 days or more gets the same checkbox as any idle
worktree; a younger one is listed with size and age and cannot be ticked. A record no run has
written to for a month is not in use, and the month is the line you named yourself. The 30 is a
number in the machine file, so the other two options are the same code with a different number
(`show-only` = never, `offer-all` = 3 days). Nothing is replanned whichever you pick.
