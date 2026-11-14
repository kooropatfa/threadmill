---
id: 0302-actions-archive-location
area: actions
raised_by: plan-actions
created: 2026-11-14T00:02:00Z
status: superseded
recommended: home-archive
chosen: home-archive
confirmed_by: planner (batch-review simplification)
confirmed_at: 2026-11-14T00:50:00Z
affects_milestones: [act3, act4, life2]
artifact: areas/actions/artifacts/archive-location.md
options:
  - key: home-archive
    label: A visible folder in your home directory
    tradeoff: plain files you can open in Finder, one folder per parking with a list of every file; they stay when a repo folder is deleted or cloned again; on this machine the ~/Archiwum-worktree folder you already used; one line in the settings file moves it, for example to an external disk; recommended
  - key: inside-repo
    label: Hidden inside each repository's .git folder
    tradeoff: nothing new in your home folder; but you do not see the copies, and they are deleted together with the repo folder, so a fresh clone has none of them
  - key: ask-path
    label: No default - you name the folder first
    tradeoff: you choose the place before anything is copied; until you do, every park stops with "set the archive folder first"
---
## Decision
When a worktree folder is cleared away, where should the tool keep the copies of files git does not save, such as `.env` files and keys?

## Why this matters now
Parking keeps commits, staged changes and working files inside the repository. What is left are
files git ignores and nothing rebuilds: `.env`, keys, local notes, generated images. They are
copied aside and checked file by file before the folder is removed. In familyhub, 13 of the 31
record folders older than a month hold such files. The copies contain secrets, so the folder is
readable by you only, the tool never prints what is in them, and it never deletes them: you remove
them by hand when you no longer need them.

## Recommendation & assumption (planning proceeds under this)
`home-archive`, pointed at `~/Archiwum-worktree/` - the folder the two manual cleanups already used
(2026-11-06 and 2026-11-13). It is the only option where the copies outlive deleting or re-cloning
the repo, and the only one where you can see them. A single parking that would copy more than
1 GB is refused and tells you which folders to put on the "may be deleted" list instead, so the
archive cannot fill the disk again.

`act3` is built under this option, and `act4` restores from it. `inside-repo` and `ask-path` each
change one default in `act3` and one line of the docs in `life2`; nothing else is replanned.

## Resolution (2026-11-14)
Not raised as a question: `inside-repo` loses the copies when the repo folder is deleted and
`ask-path` blocks every park, so neither is a real alternative; the location is a key in the
machine file (the `0301` rule). The code default stays generic; `/t-w` on first run offers
`archive_dir` beside `roots`, on this machine `~/Archiwum-worktree`. Stated to the owner as
information he can veto: copies of `.env` files and keys from parked folders stay there, readable
only by him, until he deletes them. Correction to the text above: the archive outlives a re-clone,
but the pins and the registry live in `.git`, so after a re-clone nothing can be unparked.
