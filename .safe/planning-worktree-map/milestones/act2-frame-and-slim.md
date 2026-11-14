---
id: act2
slug: frame-and-slim
owns:
  - skills/threadmill/bin/lib/wtmap/actions/run/**
  - skills/threadmill/bin/lib/wtmap/actions/slim/**
depends_on: [act1, inv2, prov1]
done_when: `node skills/threadmill/bin/worktree-map.mjs --selftest` passes with every case and mutation listed under `## Gate`, whose cases live under `bin/lib/wtmap/actions/run/` and `bin/lib/wtmap/actions/slim/`.
out_of_scope:
  - Preserving work - `park` and `unpark` are act3. Until act3 plugs in, a `park` row is refused `op-unavailable` and nothing else happens to it.
  - Finishing or rolling back an interrupted operation - act4. This milestone lists them and refuses to act on a worktree that has one.
  - A `--force`, or any flag or field that overrides a refusal; selecting rows by age or verdict.
  - Measuring sizes - `plan` quotes the saved inventory's `disk` figures with that inventory's date, and prints no size when there is none.
  - Pruning saved dry runs or journal lines - the registry only grows in v1.
  - Polish output - command output is English, reasons are codes.
expected_coordination:
  - act1 - the predicate and the no-follow walker it expands entries with (the apply-time re-walk), the plan validator, the event shapes, the refusal codes (`record-in-use` included) and the `interrupted` fold come from there and are not re-derived here. A code missing from act1's closed list is a thread to act1.
  - inv2 - "active" is `isActive(row, policy)`, and `isActive(row, policy, { runEnd: true })` for a row with a verified `run_end` marker; yes and unknown both refuse, and this milestone names no activity source. The agent file and the record's state are read only through inv2's record reader (fail-closed) and `FINISHED_STATUSES`; never the fail-open readers of `ownership.mjs` or `beats-dir.mjs`, never `safe-write.mjs`'s `TERMINAL_STATUS` (it counts `idle`). Whether a target is a record checkout, and whether a run uses it, is the `record` block's verdict.
  - prov1 - every journal line goes through its writer, which returns only after the line is synced and throws on every failure; its public `io` option is what the full-disk case uses. The repository lock is prov1's exclusive-entry helper in no-wait mode, under this milestone's own name in prov1's directory. The `interrupted` collector reads prov1's memoized repo-scope `registry` block; "unreadable means error" is tested there, once.
  - inv1 - the verbs `plan`, `apply` and `slim` arrive through `command.mjs`, the collector through `collect.mjs`, the cases through `selftest.mjs`. Fresh facts come from the light re-read `ctx.scan({ only: path, light: true })` (identity, state, activity, the `record` block; no disk walk, no verdict). Saved dry runs go under `plans/` in `ctx.stateDir` through `writeStateFile`; sizes come from the saved inventory through inv1's reader.
  - prov2 - its `liveness` collector (beat file, beacon mirror, agent heartbeat, transcript folder) reaches `isActive` through the light re-read as live signals. This milestone needs it neither to build nor for its gate: its live-signal case uses an uncommitted file, and life1's fixture proves the beat path end to end.
  - act3 plugs `park` into the operation seam this milestone defines and must not edit these files. Write the seam's module name and contract into the handoff.
  - act4 composes this milestone's exported checks in a recover mode (code-review C2) instead of going through the frame. Write each export's name, and the three checks a recover skips (`interrupted-operation`, missing row, `observed.head`), into the handoff.
  - life1 calls `plan -` and then `apply <id>`, both with `--json`, and reads the per-row outcome below. It sends `run_end: { head, record, agent }` per member and `{ head, record, record_checkout: true }` for the record checkout; this milestone verifies both. A member's `head` comes from the branch its committed agent file names, not from the light read that gives `observed.head` (C12).
  - view2 copies a block that runs `plan`; the copied form is act1's. Nothing here reads the page.
---
## Scope

You own the frame every change goes through and the first change: `plan` (always a dry run, saved under an id), `apply <id>` (re-checks every row on a fresh light read and does at most what the dry run showed), the repository lock, the journal order prepared -> act -> completed, `slim` (contract C3), decision 0002's end-of-work exception behind a verified `run_end` marker, and each repository's `interrupted` list.

## Why the frame and `slim` together

`slim` is the simplest change that exercises the whole frame - dry run, saved id, re-check, lock,
prepared-before-delete, completed - with nothing to preserve. `park` then adds only what is its
own. Milestone shape and sanity gate: `skills/threadmill/SKILL.md` -> "For planners". Contracts
C2, C3 and C5: `.safe/confer/2026-11-13-2200-worktree-map-approach.md`. Shapes and codes:
`.safe/planning-worktree-map/areas/actions/artifacts/shapes.md`.

## Settled for the agent (engineering choices, already made)

- **Two calls, never a flag.** `plan <file|->` and `slim <path>...` only ever dry-run; `apply
  <id>` is the only verb here that deletes. Dry-run-first then holds for every caller by
  construction: the page, the terminal and the end-of-run command.
- **Saved dry runs** live under `plans/` in `ctx.stateDir`, written through inv1's
  `writeStateFile`. An id applies once (`already-applied`). The saved file bounds what `apply`
  may do; it is never evidence.
- **Re-check, on every read.** At `plan`, before `apply` prepares a row and again immediately
  before its first deletion, each time from a light re-read. Refused: path identity or id
  changed, the main checkout, a missing, unregistered or current-session row, any block error,
  HEAD differs from `observed.head`, `isActive` yes or unknown, the caller's real working
  directory inside the target, the lock held (`busy`), an interrupted operation on that worktree,
  a target set larger than the dry run's. **Record in use (C5):** a target the `record` block
  calls a record checkout is refused `record-in-use` while that block shows any run using it - a
  page plan and a `run_end` row alike. Record age never refuses: the 30-day rule of decision 0101
  decides what the page offers, not what an explicit request may do.
- **The checks are composable exports (code-review C2).** Each re-check above is its own exported
  function that answers with the frame's code: the lock, path identity, the live-signal check
  (`isActive` over `live` sources), the C1-C3 refusals, record-in-use, the `observed.head`
  comparison, the missing-row check and the interrupted-operation check. The frame composes all of
  them. act4's recover mode composes them without the last three, because a half-removed directory
  has no row a light read can give.
- **Sizes are quoted, not measured.** `plan` takes each row's `disk` figures from the saved
  inventory with that inventory's date; no disk walk at `plan` or `apply`.
- **The end-of-work exception (decision 0002).** A folder the run's committed agent file names as
  finished may be parked right after its PR lands, mid-run included, unless something wrote there
  in the last 15 minutes. Only a plan row carrying `run_end` gets it, and only once verified:
  - member `{ head, record, agent }`: HEAD equals `head` at every read (`run-end-head-mismatch`);
    the agent file `agent`, read through inv2's record reader as committed at the HEAD of the
    record checkout `record`, names this worktree's real path and its current branch and holds a
    status in `FINISHED_STATUSES` (`idle` is not finished); and HEAD is the commit the work ended
    on (code-review C12): HEAD's committer time is not later than that of the record commit that
    marked the member finished - the oldest commit of the trailing run, in the record checkout's
    history of that agent file, whose version (each read through the record reader) holds a
    finished status. A commit made after the finish, or a finish commit that cannot be found,
    refuses `run-end-unverified`. The schema's one candidate field, `last_commit_on_branch`, is not
    used: `bootstrap-agents.mjs` seeds it null, no tool writes it, and the finished agent files of
    Threadmill's own record hold null;
  - record checkout `{ head, record, record_checkout: true }`: HEAD equals `head`, `record` is the
    row's own path, and the row passes the record-in-use check like every record-checkout target.

  Otherwise `run-end-unverified`. A record that cannot be read refuses; it never reads as "no
  agent file". An uncommitted edit of an agent file counts for nothing, so a hand-written plan
  cannot claim the exception. A verified row is judged by `isActive(row, policy, { runEnd: true })`:
  a session, a beat or an uncommitted file newer than 15 minutes still refuses, as do an operation
  in progress, the lock and every C1-C3 refusal. The marker and the plan's `by` are copied into
  every event and echoed in the outcome. The page never writes a marker.
- **Journal order (C2).** Concrete targets checked -> one `prepared` line per worktree naming
  every target (long lists in chunks; no line near 1 MB) -> delete -> tracked state compared ->
  `completed`. A throw anywhere before the first deletion leaves everything in place.
- **Probe writability before `prepared`.** Agent sandboxes mount `.git/worktrees` read-only, so an
  operation started there fails halfway. Refuse `not-writable` up front instead.
- **The lock.** One acting run per repository, taken with prov1's helper without waiting; a lock
  the helper cannot prove dead is held.
- **The operation seam.** One descriptor per operation, found under `actions/**` by a well-known
  module name; `apply` dispatches on `action`; a missing descriptor is `op-unavailable`. Name it
  and write its contract into the handoff for act3.
- **Outcome per row**, text or `--json`: worktree id, path, action, `head` always, reasons as
  `[{ code, data }]`, and one of `slimmed` | `parked` | `refused` | `failed` (nothing removed) |
  `interrupted` (prepared and partly done; the `recover <op_id>` line is printed). The dry run's
  own JSON carries its id, the plan's `by` and, per row, what would happen or the refusal codes.
- **`interrupted` in the inventory.** A repo-scope collector over prov1's `registry` block and
  act1's fold: `repos[].interrupted` with op id, op, worktree id, path, prepared at and the full
  `recover <op_id>` command line built from `ctx.entry`. An error envelope from the block makes
  this an error block for that repository only, never an empty list. view1 flattens the lists.

## Traps

- **Remove-then-journal is what the spike's `slim-apply.mjs` did**, and the confer rejected it: on
  a full disk the journal append is the step most likely to fail, after the files are gone.
- **ENOSPC is the normal case for this tool.** The append fails, the deletion never starts.
- **Recursive removal must not follow symlinks.** The predicate guarantees none above the root;
  inside it, a link is removed as a link.
- **Sizes are upper bounds** (hard links, APFS clones). Say "up to" and never promise a number.
- **Read with `--no-optional-locks`** (the git runner does): a status call must not rewrite the
  index of a worktree it is only checking.
- **A plan is a request, not evidence** (C2). Nothing in it - not the verdict, not a size, not a
  target list - is trusted at apply.
- **Committer time has one-second resolution and is a clock, not an order.** Fixtures run fast:
  set `GIT_COMMITTER_DATE` explicitly in the C12 cases, or a commit made after the finish shares
  its second and passes. A branch rebased after the finish carries new committer times and is
  refused; that is the safe side, and `/t-w` parks it later.

## Gate

Cases, on hermetic fixtures:

1. `plan` and `slim` leave every repository byte- and mtime-identical and save one dry run whose
   id `apply` accepts exactly once; a malformed plan exits 2 and saves nothing.
2. `apply` deletes only targets its dry run listed, has the `prepared` line on disk before the
   first deletion and `completed` after it, and leaves the tracked state unchanged; a symlink
   inside a root that points outside is removed as a link and its target survives.
3. `apply` refuses with its code a row whose HEAD moved, that turned active, whose path now names
   another worktree, whose discard set grew, whose repository lock is held, or that has an
   interrupted operation, and a record checkout whose record holds a `run.json` or an unfinished
   agent file (`record-in-use`), from a page plan and under a `run_end` marker alike.
4. An injected journal failure through prov1's `io` deletes nothing.
5. A verified member marker accepts a row with a commit (made before the record commit that marked
   it finished), an index change and a reflog entry from a minute ago; the same row with an
   uncommitted file written a minute ago is refused `active`. A verified record-checkout marker on
   an unused, idle-for-minutes record is accepted.
6. A marker whose agent file is missing, names another worktree or branch, holds `working` or
   `idle`, or is finished only in an uncommitted edit is refused `run-end-unverified`, and so is
   one whose record cannot be read.
7. A repo's `interrupted` block lists a prepared-only operation with its `recover <op_id>` line.
8. A member whose HEAD is a commit made after the record commit that marked it finished (committer
   time set one minute later) is refused `run-end-unverified`; the same member at the commit
   before the finish is accepted (C12).
9. Each exported check, called alone outside the frame, refuses its case-3 row with the code the
   frame gives; the composition without `interrupted-operation`, missing row and `observed.head`
   accepts a worktree whose only refusal is an interrupted operation (code-review C2).

Mutations - the gate exits 1 after each single change; run once by the building agent and listed
in its handoff. A mutation that leaves the gate green is a finding to report, not one to drop:

1. deleting before the `prepared` append returns;
2. deleting after that append threw;
3. skipping the HEAD re-check at apply;
4. deleting a target the dry run did not list;
5. accepting a `run_end` marker without reading its agent file from the committed record;
6. reusing the dry run's checks instead of re-running the predicate at apply;
7. skipping the record-in-use check at apply;
8. dropping the comparison of HEAD's committer time with the record commit that marked the member
   finished (C12).

## Cut

`--force` and every override; selectors by age or verdict; pruning of dry runs; a per-row
confirmation prompt (the two-call split is the confirmation); a waive-by-name list and a
live-window policy key (the live rule is one constant in `verdict.mjs`).
