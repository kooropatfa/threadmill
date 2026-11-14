---
id: 0101-inventory-record-checkouts
area: inventory
raised_by: plan-inventory
created: 2026-11-13T21:22:00Z
status: confirmed
recommended: offer-old
chosen: offer-old
confirmed_by: Marek (AskUserQuestion, batch review)
confirmed_at: 2026-11-14T01:14:00Z
affects_milestones: [inv2]
artifact: areas/inventory/artifacts/inventory-contract.md
options:
  - key: offer-old
    label: Tickable after a month of silence
    tradeoff: old records can be parked from the map (up to 11.9 GB in familyhub today), younger ones are only shown with their size; recommended
  - key: show-only
    label: Shown, never tickable
    tradeoff: the map only reports size by age; records are parked solely by the end-of-run cleanup, so the 18.5 GB already on disk stays until you do it by hand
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

## Simplified (2026-11-14)
Option `offer-all` dropped: you named the month yourself, and 3 days would offer the record
folders of runs that are only on hold. `offer-old` also obeys confer contract C5: a record folder
is offered only when no other run uses it, never on age alone. If you pick `show-only`, old record
folders are never parked from the map at all - only by a run's own cleanup.
