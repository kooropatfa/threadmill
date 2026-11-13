---
id: 0402-view-parked-on-the-page
area: view
raised_by: plan-view
created: 2026-11-13T21:16:00Z
status: to-confirm
recommended: section
chosen: null
confirmed_by: null
confirmed_at: null
affects_milestones: [view1, view2]
artifact: areas/view/artifacts/parked-section.md
options:
  - key: section
    label: A closed "Zaparkowane" section with a restore command per row
    tradeoff: you see where every parked worktree went and what it was about; the scan has to carry parked entries with their description kept from the day of parking, and no milestone owns that piece yet; recommended
  - key: count
    label: One line with the number of parked worktrees
    tradeoff: least work; to see what is parked you go to the terminal
  - key: none
    label: Parked worktrees are not shown in v1
    tradeoff: nothing to build; after a cleanup the page just gets shorter and you have to trust that the work is still there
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
no parked entries. The data exists (the actions area derives both lists from its journal, and
provenance can join the description), but which milestone puts them into the scan is still open
between those two areas (view thread T6). Choosing `section` means the orchestrator assigns that
piece at synthesis; `count` needs only the two numbers; `none` removes the section from `view2`
and the count lines from `view1`.
