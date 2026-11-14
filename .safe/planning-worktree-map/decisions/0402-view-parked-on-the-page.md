---
id: 0402-view-parked-on-the-page
area: view
raised_by: plan-view
created: 2026-11-13T21:16:00Z
status: confirmed
recommended: section
chosen: section
confirmed_by: Marek (AskUserQuestion, batch review)
confirmed_at: 2026-11-14T01:14:00Z
affects_milestones: [view1, view2]
artifact: areas/view/artifacts/parked-section.md
options:
  - key: section
    label: A closed "Zaparkowane" section with a restore command per row
    tradeoff: you see where every parked worktree went and what it was about; the scan carries parked entries with their description kept from the day of parking (planned in the actions area); recommended
  - key: count
    label: One line with the number of parked worktrees
    tradeoff: least work; to see what is parked you go to the terminal
---
## Decision
After you park a worktree its directory is gone and its branch stays in the repo. Should the page
keep showing it?

Po polsku: po zaparkowaniu katalog znika, gałąź zostaje w repo. Czy strona ma dalej pokazywać
zaparkowane worktree - jako zwiniętą sekcję z poleceniem przywrócenia, jako samą liczbę, czy wcale?

## Why this matters now
You asked to see "how not to lose it". The first real cleanup will park a couple of hundred
worktrees. Without an answer here the next page lists fewer rows and gives no sign of where the
rest went.

## Recommendation & assumption (planning proceeds under this)
`section`. A closed, read-only section: name, what it was about, when it was parked, where the
work lives now, and a button that copies the restore command. An interrupted operation, when
there is one, is announced above the list, because that is the one state that needs you. The
terminal table prints a count line for each.

`view1` and `view2` are scoped under this option and render nothing for it when the scan carries
no parked entries. The actions area puts both lists into the scan (`interrupted` in `act2`,
`parked` in `act3`, orchestrator ruling on view thread T6), with the description joined through
provenance; neither view milestone waits for them. `count` needs only the two numbers; `none`
removes the section from `view2` and the count lines from `view1`.

## Simplified (2026-11-14)
Option `none` dropped: it contradicts "how not to lose it" - the first cleanup would remove about
200 rows without a trace - and the data is collected anyway, because `unpark <op_id>` needs it.
The interrupted-operation notice is always shown (contract C2), whatever is chosen here. The
question is now section or count.
