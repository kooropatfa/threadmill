---
id: 0201-provenance-keep-prompt-excerpt
area: provenance
raised_by: plan-provenance
created: 2026-11-13T22:05:00Z
status: to-confirm
recommended: excerpt
chosen: null
confirmed_by: null
confirmed_at: null
affects_milestones: [prov2, prov3]
artifact: areas/provenance/artifacts/prompt-excerpt-preview.md
options:
  - key: excerpt
    label: Keep the first 200 characters
    tradeoff: the map can still say what an old worktree was for after the transcript is gone; a short piece of your prompt stays in the repo's .git folder for good; recommended
  - key: pointer
    label: Keep only the session id and the date
    tradeoff: nothing you typed is copied anywhere; after about six weeks the row says who and when, not what for
  - key: full
    label: Keep the whole first prompt
    tradeoff: the most context; long private text stays in .git permanently
---
## Decision
When the map first sees a worktree, may it save the beginning of the prompt that started it, so
it can still tell you what the worktree was for after Claude deletes the transcript?

## Why this matters now
Claude keeps session transcripts for about six weeks. That is why the prototype could say who
started a worktree for only about half of your 325. The map will now write down what it finds
the first time it sees a worktree, in a file inside the repo's `.git` folder. That file is never
committed and never pushed, but it does stay on disk, and it is copied when someone copies the
whole repo folder. The same question covers the workspace name Paradev stores, because that name
is the prompt you opened the workspace with. Text that already lives in the repo (a milestone's
scope, a plan title) is kept either way.

## Recommendation & assumption (planning proceeds under this)
`excerpt`. You asked for "what it is about" as a first-class field (R2), and for a worktree left
alone for two months the first line of the prompt is usually the only place that says it. 200
characters is enough to recognise the task and too short to hold a whole brief. `prov2` produces
the excerpt and `prov3` stores it. Choosing `pointer` removes one field before the write;
choosing `full` lifts the length limit. Neither replans anything.
