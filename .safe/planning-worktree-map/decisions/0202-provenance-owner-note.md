---
id: 0202-provenance-owner-note
area: provenance
raised_by: plan-provenance
created: 2026-11-13T22:06:00Z
status: to-confirm
recommended: note-command
chosen: null
confirmed_by: null
confirmed_at: null
affects_milestones: [prov3]
artifact: null
options:
  - key: note-command
    label: One terminal command to write a note
    tradeoff: a worktree the map cannot explain gets your own line, shown first and marked as yours, and it survives parking; one more small command to build; recommended
  - key: later
    label: Not in the first version
    tradeoff: less to build now; a worktree the map cannot explain stays "unknown" every time you open the page, and whatever you find out about it you have to remember yourself
---
## Decision
Do you want to be able to write your own one-line note on a worktree ("this is the abandoned
attempt at X, safe to park"), which the map then shows instead of its own guess?

## Why this matters now
For about half of today's worktrees the map will say "unknown" about who started them, because
the transcripts are gone. The page will offer a question you can paste into an agent to find out
what is in such a worktree. Without a note there is nowhere to put the answer, so you would ask
again next month. The confer agreed that a recorded origin "can be corrected later"; this is the
smallest form of that.

## Recommendation & assumption (planning proceeds under this)
`note-command`. One command in the terminal: the worktree and one line of text. The note is
stored next to the other records, replaces the headline on the row and leaves "who started it"
untouched. Editing a note on the page itself is NOT planned. If you choose `later`, `prov3` drops
the command and nothing else changes: the record format keeps room for it, so adding it later
needs no migration.
