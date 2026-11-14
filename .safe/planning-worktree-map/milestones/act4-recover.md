---
id: act4
slug: recover
owns:
  - skills/threadmill/bin/lib/wtmap/actions/recover/**
depends_on: [act3]
done_when: `node skills/threadmill/bin/worktree-map.mjs --selftest` passes with every case and mutation listed under `## Gate`, whose cases live under `bin/lib/wtmap/actions/recover/`.
out_of_scope:
  - An interrupted `unpark` - it never deletes or overwrites, so there is nothing to roll back; it is retried with `--to` (act3).
  - Acting without the owner's or a caller's explicit `--apply` - nothing recovers by itself, and the end-of-run command stops at an interrupted operation instead of calling this.
  - Working without a readable registry - `recover` stops before changing anything and prints the by-hand git commands; it never guesses from the refs alone.
  - Bringing back what `slim` removed - rebuildable roots are rebuilt by their command, discarded files are gone (C3), and the output says which is which.
  - Merging a rollback into the half-removed original, or removing that original - it stays as it is, the map lists it, and the owner decides.
  - Deleting rescue refs or archives after a finish or a rollback.
  - Work lost before this tool existed, directories git does not know, a registry that was deleted.
expected_coordination:
  - act3 - three exports named in act3's handoff: the verification walk (finish), the restore path into a path that does not exist (rollback), and the injectable stop inside the removal (the cases). Never re-implement any of them.
  - act2 - `recover` composes act2's exported checks in recover mode (named in act2's handoff), never the plan frame, and writes through the same journal. A bare `recover` prints the list act2's `interrupted` collector builds; this milestone never folds the journal itself. An interrupted operation makes act2 refuse that worktree with `interrupted-operation`, whose data carries the `recover <op_id>` line.
  - act1 - refusal codes (a new one is a thread to act1), the event shapes of `prepared`, `completed` and `rolled-back`, and the predicate a slim finish re-runs.
  - life1 stops and prints the `recover <op_id>` line when one of its targets has an interrupted operation; it never calls `recover` (actions thread A4.2).
  - view2 announces interrupted operations with the command line from act2's collector; nothing here talks to the page.
---
## Scope

You own `recover`: bare, it prints every operation that wrote `prepared` and never `completed` (contract C2); with an op id it shows what is still on disk and, with `--apply`, finishes or rolls back. Finishing removes only what act3's verification walk accounts for. Rolling back a park restores it through act3's restore path into a fresh `--to` path and leaves the half-removed original untouched; rolling back a slim deletes nothing and prints the rebuild commands.

## Why it is separate, and last

It is the one milestone that acts on a state nobody planned for, after a crash or a full disk, so
it gets its own cases and campaign. Everything it does to the disk is act3's code reached through
act3's exports; what is its own is the choice between finish and rollback and the guards around
them. Milestone shape and sanity gate: `skills/threadmill/SKILL.md` -> "For planners". Contract
C2: `.safe/confer/2026-11-13-2200-worktree-map-approach.md`.

## Settled for the agent (engineering choices, already made)

- **Three verbs in one.** `recover` lists; `recover <op_id> --finish` or `recover <op_id>
  --rollback --to <path>` shows what it would do; `--apply` acts. It takes the repository lock
  like every acting verb.
- **Recover mode, not the plan frame (code-review C2).** The frame would refuse every interrupted
  operation for the very `interrupted-operation`, missing row and `observed.head` mismatch that
  recover exists to clear, and a light read of a half-removed directory gives no row. So recover
  composes act2's exported checks itself: identity and targets come from the journal's `prepared`
  event (worktree id, path, HEAD, targets), never from a light read of what is left; then the
  repository lock, the live-signal check (`isActive` over its `live` sources) and the C1/C2
  refusals that still apply. Skipped, and only here: `interrupted-operation`, the missing-row
  check and the `observed.head` comparison. Finishing a `slim` goes the same way.
- **Finish a park.** The directory may be intact, partly removed or gone. act3's verification walk
  runs over what is still there against the `prepared` record: every entry must be captured,
  archived or inside a disposable root, with the same bytes as at park time. Then the removal
  completes, git's entry is pruned, `completed` is written. An entry not accounted for (written
  after the crash) refuses `unaccounted-entry`; rollback is the way out.
- **Roll back a park.** act3's restore path builds a new worktree at `--to` from the pins and the
  archive: the pinned HEAD, staged and working content as two separate steps, the archived files
  copied back and re-hashed; attached to the branch only when act3's rule allows, else detached.
  `--to` is required and must not exist (`target-exists`). The original path is not written to,
  not merged into and not removed; the output names it and what is still in it. `rolled-back`
  carries the new path.
- **Finish a slim.** The remaining targets pass the predicate and the recover-mode checks again,
  then go; `completed`. **Roll back a slim**: nothing is deleted; `rolled-back` names what was
  already gone, with the rebuild command for a root and "cannot be brought back" for a discarded
  file.
- **Space first.** A rollback writes onto the disk that was full. Check that the restored bytes
  fit before calling the restore path (`insufficient-space`).

## Traps

- **Find the directory by the journal's path, never by git's listing.** After a partial removal
  git may no longer list it, or may list it with its admin entry and no `.git` file.
- **Git removes the working directory before its own admin entry.** If the entry is gone too, what
  is left on disk is not a worktree for git at all.
- **A file that appeared after the crash may be the owner's newest work.** Finish refuses it and
  rollback never touches the original, so it is neither overwritten nor deleted.
- **A torn `completed` line reads as interrupted.** Finish then finds the directory gone and only
  writes `completed`: finishing twice must be harmless.
- **A rollback of a park interrupted before anything was removed leaves two copies** - the intact
  original and the restored one, probably detached because the original still holds the branch.
  The output names both; `--finish` was the cheaper way out there, and the listing says so.

## Gate

Cases, on hermetic fixtures that interrupt a park through act3's removal stop at three points -
after `prepared` with nothing removed, partway through the removal after the worktree's `.git`
file was removed (files still on disk, no row a light read can give), after the removal but before
`completed` - and a slim partway:

1. A bare `recover` lists all four with their op ids, and `recover <op_id>` without `--apply`
   changes nothing.
2. `--finish --apply` completes each, the park interrupted after its `.git` file was removed
   included, and journals `completed`; a second finish is harmless; a finish refuses
   `unaccounted-entry` while the directory holds an entry the `prepared` record does not account
   for.
3. `--rollback --to <fresh path> --apply` of each park, the one interrupted after its `.git` file
   was removed included, leaves a registered worktree at that path at the pinned HEAD with the
   staged content, the working files and the archived files restored, leaves the original path
   byte-identical, and journals `rolled-back`; a `--to` that exists is refused `target-exists`.
4. Rolling back the slim deletes nothing further and prints the rebuild commands; finishing it
   re-runs the predicate on the remaining targets.
5. With the registry unreadable, `recover` changes nothing and prints the by-hand git commands.

Mutations - the gate exits 1 after each single change; run once by the building agent and listed
in its handoff. A mutation that leaves the gate green is a finding to report, not one to drop:

1. letting rollback restore into the original path;
2. finishing a park without act3's verification walk;
3. finishing a slim without re-running the predicate on its remaining targets.

## Cut

Automatic recovery on start-up; recovery of `unpark`; recovery without the registry; pruning
after recovery; restoring in place over a half-removed original.
