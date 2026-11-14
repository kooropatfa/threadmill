---
id: 0401-view-copied-plan-form
area: view
raised_by: plan-view
created: 2026-11-13T21:15:00Z
status: superseded
recommended: command
chosen: command
confirmed_by: planner (batch-review simplification)
confirmed_at: 2026-11-14T00:50:00Z
affects_milestones: [view2, act1]
artifact: areas/view/artifacts/copied-plan.md
options:
  - key: command
    label: A ready command with the plan inside
    tradeoff: one block to paste into a terminal or to an agent, and it only shows what would happen; the block is long when many worktrees are ticked; recommended
  - key: text
    label: A plain Polish list, as in the prototype
    tradeoff: easiest to read; works only through an agent, which has to turn the list into commands itself and can misread a path
  - key: file
    label: A plan file saved to Downloads plus one short command
    tradeoff: nothing long to paste; plan files pile up in Downloads and you no longer see the plan where you paste it
---
## Decision
You tick worktrees on the page and press "Kopiuj plan". What should land on the clipboard?

Po polsku: zaznaczasz worktree i klikasz "Kopiuj plan". Co ma trafić do schowka - gotowe
polecenie z planem w środku, sama lista po polsku dla agenta, czy plik w Pobranych i krótkie
polecenie?

## Why this matters now
It is the one gesture that connects the page to the tool that parks and slims. The page
(`view2`) and the plan intake (`act1`) have to speak one format, and the three options are three
formats. The sketch shows each on the same three worktrees.

## Recommendation & assumption (planning proceeds under this)
`command`. The copied block is three comment lines in Polish (how many, how much space, the date
of the scan) and one command with the plan inside. That command only checks and shows: what
would happen, what is refused and why. Its last line is the short command that carries it out.
The page itself has no button that executes anything.

It works in a terminal and in a conversation with an agent, so you do not have to pick a
workflow up front. Each row carries the commit the page saw, so a worktree that moved since the
scan is refused with a reason instead of being parked on old information.

`view2` and `act1` are scoped under this option and already agree on the format (view thread T5,
actions' answer). `file` keeps the format and changes only how it travels. `text` drops the
machine-readable plan from the page, so the copy-out part of `view2` is replanned.

## Resolution (2026-11-14)
Not raised to the owner: the confer left "the exact shape of what the page copies out" to the
planners, and `view2` and `act1` already agree on `command`. It is the wire format between them,
the same class as `0301`. The owner-facing promise - copying never executes anything, a second
explicit command does - is already a hard constraint. The sample block is shown to him as
information.
