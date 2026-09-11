---
id: 20260911-0010-the-orchestrator-merges-inside-the-worktree-every-agent-writes-through
title: Collection merges run inside `_safe`, the same worktree every live agent's safe-write commits through
status: fixed
tracked_by: "cs1"
fixed_by: "cs1"
priority: high
type: bug
created: 2026-09-11T00:10:00Z
updated: 2026-09-11T07:15:04Z
cites: ["run:close-the-books", "backlog:20260910-2200"]
---
# A peasant branch is merged inside the worktree the fleet is writing through

## What was observed

`cb4` reported it while five peers were still live:

> `_safe` is mid-merge right now — `MERGE_HEAD` = `a374758` with `UU skills/threadmill/bin/safe-selftest.mjs`
> unresolved. I did not touch it. Worth knowing that a peasant branch is being merged inside the same
> coordination worktree every agent's `safe-write` writes through; my writes happened to land around
> it cleanly.

**"Happened to" is the finding.** The orchestrator collects by running `git merge` in
`<worktrees_root>/_safe`, because that is where the run branch is checked out. Every live Peasant's
`safe-write.mjs` — `--stage`, `--send`, `--reply`, `--beacon` — commits in that same worktree, under
the write-lock. The lock serialises *writers*; it does not know about a merge the orchestrator started
outside it.

## The window

Between `git merge` and the resolving commit, that worktree has:

- a `MERGE_HEAD`, so any `safe-write` commit in the window becomes part of the merge rather than a
  commit of its own,
- conflicted paths in the index (`UU`), which `git add` of an unrelated path will happily leave,
- a working tree that is neither branch.

On this run the window was minutes long, held a real conflict (`cb1` and `cb2` both took `S88b`), and
at least four agents were live. Nothing was lost — and nothing about the design made that true.

## Why it stayed invisible

The same reason as `20260910-2200`: the orchestrator verified *outcomes*. Every gate after every
collection was green, so the hazard never announced itself. `cb4` saw it only because it read
`git status` in a worktree it does not own, for an unrelated reason.

## Directions

- **Collect somewhere else.** A throwaway worktree on the run branch, merged and gated there, then
  fast-forwarded into `_safe` — a fast-forward has no window.
- **Or take the write-lock for the merge**, so `safe-write` serialises against it like any other
  writer. Cheapest if the lock's fencing already covers a long hold.
- **Or refuse to write while `MERGE_HEAD` exists** — the loudest, and it turns a silent race into a
  message a Peasant can act on, which is the pattern `cb1` just established for the beat.

## Why high

It is a data-integrity window on the record itself, in the one worktree the whole design routes
writes through — and the run that found it is the third consecutive one to discover that the
orchestrator's own procedure was never gated.

## Resolution — cs1, run clear-the-shelf (2026-09-11T07:15:04Z)

Fixed by `cs1`, collected at `b9cbe27`. BOTH halves: the code refusal (`66a899b` — `safe-write.mjs:1152` dies `MID-MERGE` naming the state, inside the lock before staging, pinned by `S100-cs1`) and the procedure (`b5f99b5` — `references/launch-modes.md` → *Collecting a milestone* now merges in a throwaway worktree and `git merge --ff-only`s `_safe`). **The orchestrator ran the new procedure for every collection in this run before cs1 landed it, and it earned its keep twice:** on cs6's collection the run branch moved during the gate, the ff was refused, and the retry re-merged onto the new tip without re-gating; and the `--ff-only` concurrency refusal cs1 documented (`Diverging branches can't be fast-forwarded`) is the same one the orchestrator hit. Collection never merged inside `_safe` in this run.
