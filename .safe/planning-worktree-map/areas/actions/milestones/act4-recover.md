---
id: act4
slug: recover
owns:
  - skills/threadmill/bin/lib/wtmap/actions/recover/**
depends_on: [act3]
done_when: Running `node skills/threadmill/bin/worktree-map.mjs --selftest` exits 0 with 0 FAIL while running the cases under `bin/lib/wtmap/actions/recover/`, which interrupt a park on hermetic fixtures at three points - after `prepared` with nothing removed, partway through the removal, and after the removal but before `completed` - and a slim partway, and show that `recover` lists all four with their op ids and changes nothing without `--apply`; that `--finish --apply` completes each and journals `completed`, but refuses while the directory holds an entry the `prepared` record does not account for; that `--rollback --apply` of each park leaves a registered worktree at the pinned HEAD with the staged content, the working files and the archived files restored, keeps a file that survived or appeared after the interruption untouched and lists it as a conflict when it differs, and journals `rolled-back`; and that rolling back the slim deletes nothing further and prints the rebuild commands - and exits 1 after each of three single changes, run once by the building agent and listed in its handoff: letting rollback overwrite a file that is on disk, letting finish remove an entry the `prepared` record does not account for, and finishing a slim without re-running the predicate on its remaining targets.
out_of_scope:
  - An interrupted `unpark` - it never deletes or overwrites, so there is nothing to roll back; it is retried with `--to` (act3).
  - Acting without the owner's or a caller's explicit `--apply` - nothing recovers by itself, and the end-of-run command stops at an interrupted operation instead of calling this.
  - Working without a readable registry - `recover` stops before changing anything and prints the by-hand git commands; it never guesses from the refs alone.
  - Bringing back what `slim` removed - rebuildable roots are rebuilt by their command, discarded files are gone (C3), and the output says which is which.
  - Deleting rescue refs or archives after a finish or a rollback.
  - Work lost before this tool existed, directories git does not know, a registry that was deleted.
expected_coordination:
  - act3 - a park rollback goes through act3's restore path (the same rebuild of staged and working content `unpark` uses) and act3's injectable removal stop, both exported by act3. Never re-implement either; thread act3 for the export names.
  - act2 - `recover` takes the repository lock, re-checks through the frame, writes through the same journal, and reads the `interrupted` list act2 ships. An interrupted operation makes act2 refuse that worktree with a code whose data carries the `recover <op_id>` line.
  - act1 - refusal codes (a new one such as `unaccounted-entry` is a thread to act1), the `interrupted` fold, and the predicate a slim finish re-runs.
  - life1 stops and prints the `recover <op_id>` line when one of its targets has an interrupted operation; it never calls `recover` (actions thread A4.2).
  - view2 announces interrupted operations with the command line from act2's collector; nothing here talks to the page.
---
## Scope

You own `recover`: it lists every operation that wrote `prepared` and never `completed` (contract C2), shows what is still on disk for each, and with `--apply` either finishes it or rolls it back. Finishing removes only what the `prepared` record accounts for. Rolling back a park rebuilds the worktree from its pins and archive without overwriting a file that survived or appeared afterwards; rolling back a slim deletes nothing more and prints the rebuild commands.

## Why it is separate, and last

It is the one milestone that acts on a state nobody planned for, after a crash or a full disk, so
it gets its own cases and campaign. If the plan must lose a milestone, fold this into act3 (same
code paths, one large milestone), never act1 into act2. Milestone shape and sanity gate:
`skills/threadmill/SKILL.md` -> "For planners". Contract C2:
`.safe/confer/2026-11-13-2200-worktree-map-approach.md`.

## Settled for the agent (engineering choices, already made)

- **Three verbs in one.** `recover` lists; `recover <op_id> --finish` or `--rollback` shows what
  it would do; `--apply` acts. It takes the repository lock like every acting verb.
- **Finish a park.** The directory may be intact, partly removed or gone. Every entry still there
  must be accounted for by the `prepared` record exactly as at park time - captured, archived or
  inside a disposable root, with the same bytes. Then the removal completes, git's entry is
  pruned, `completed` is written. An entry not accounted for (written after the crash) refuses
  `unaccounted-entry`; rollback is the way out.
- **Roll back a park.** The path becomes a registered worktree at the pinned HEAD again (registered
  anew if git's own entry is gone). Every path the pins and the archive hold is restored only
  where nothing is on disk; staged and working content stay two separate things. A surviving file
  that differs stays as it is and is listed as a conflict, with where its pinned version lives (a
  `<ref>:<path>` or an archive path). `rolled-back` carries the conflict list.
- **Finish a slim.** The remaining targets pass the predicate and the frame's re-checks again,
  then go; `completed`. **Roll back a slim**: nothing is deleted; `rolled-back` names what was
  already gone, with the rebuild command for a root and "cannot be brought back" for a discarded
  file.
- **Space first.** A rollback writes onto the disk that was full. Check that the restored bytes
  fit before writing (`insufficient-space`).
- **Mutation campaign, and why here.** After a crash, a "helpful" overwrite or an over-eager finish
  destroys the only fresh copy of a file. The three mutations in `done_when` each remove one
  guard; one that leaves the gate green is a finding to report.

## Traps

- **Find the directory by the journal's path, never by git's listing.** After a partial removal
  git may no longer list it, or may list it with its admin entry and no `.git` file.
- **Git removes the working directory before its own admin entry.** If the entry is gone too, what
  is left on disk is not a worktree for git at all.
- **A file that appeared after the crash may be the owner's newest work.** Never overwrite it,
  never delete it.
- **A torn `completed` line reads as interrupted.** Finish then finds the directory gone and only
  writes `completed`: finishing twice must be harmless.

## Cut

Automatic recovery on start-up; recovery of `unpark`; recovery without the registry; pruning
after recovery.
