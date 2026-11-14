---
id: act2
slug: frame-and-slim
owns:
  - skills/threadmill/bin/lib/wtmap/actions/run/**
  - skills/threadmill/bin/lib/wtmap/actions/slim/**
depends_on: [act1, inv2, prov1]
done_when: Running `node skills/threadmill/bin/worktree-map.mjs --selftest` exits 0 with 0 FAIL while running the cases under `bin/lib/wtmap/actions/run/` and `bin/lib/wtmap/actions/slim/`, which show on hermetic fixtures that `plan` and `slim` leave every repository byte- and mtime-identical and save one dry run whose id `apply` accepts exactly once; that a malformed plan exits 2 and saves nothing; that `apply` deletes only targets its dry run listed, has the `prepared` line on disk before the first deletion and `completed` after it, leaves the tracked state unchanged, and refuses with its code a row whose HEAD moved, that turned active, whose path now names another worktree, whose discard set grew, whose repository lock is held, or that has an interrupted operation; that an injected journal failure deletes nothing; that a `run_end` marker matching HEAD, whose committed agent file names this worktree and branch with a finished status, accepts a row with a commit, an index change and a reflog entry from a minute ago and a session that last wrote an hour ago, but still refuses one whose session or uncommitted file was written a minute ago, and that a marker whose agent file is missing, names another worktree or branch, records an unfinished status or is finished only in an uncommitted edit is refused `run-end-unverified`; and that a repo's `interrupted` block lists a prepared-only operation and becomes an error block, never an empty list, when that repo's registry cannot be read while the other repos' blocks stay intact - and exits 1 after each of seven single changes, run once by the building agent and listed in its handoff: deleting before the `prepared` append returns, deleting after that append threw, skipping the HEAD re-check at apply, deleting a target the dry run did not list, letting the waiver drop the session signal too, accepting a `run_end` marker without reading its agent file from the committed record, and reusing the dry run's checks instead of re-running the predicate at apply.
out_of_scope:
  - Preserving work - `park` and `unpark` are act3. Until act3 plugs in, a `park` row is refused `op-unavailable` and nothing else happens to it.
  - Finishing or rolling back an interrupted operation - act4. This milestone lists them and refuses to act on a worktree that has one.
  - Deleting a branch, pushing, fetching, anything over the network.
  - A `--force`, or any flag or field that overrides a refusal; selecting rows by age or verdict.
  - Measuring what will be freed - the dry run quotes the row's `disk` block when the scan has one (inv3) and prints no size otherwise.
  - Pruning saved dry runs or journal lines - the registry only grows in v1.
  - Polish output - command output is English, reasons are codes.
expected_coordination:
  - act1 - the predicate, the plan validator, the event shapes, the refusal codes (`run-end-unverified` included) and the `interrupted` fold come from there and are not re-derived here. A new code is a thread to act1.
  - inv2 - "active" is `isActive(row, policy, { waive })` from `verdict.mjs`, answering yes, no or unknown; unknown refuses like yes, and a failed probe never reads as idle (inventory's answers to A2.2). `waive` takes only inventory's own source names (`head-reflog`, `index`, `last-commit`); the session and heartbeat signals cannot be waived, only judged against the window passed as `isActive`'s parameter (ruling 3). Record age is not an input.
  - prov1 - every journal line goes through its writer, which returns only after the line is synced and throws on every failure; its public `io` option is what the full-disk case uses. The lock is an entry of this milestone's own name in the directory prov1 exports; registry appends neither take nor wait on it.
  - inv1 - the verbs `plan`, `apply` and `slim` arrive through `command.mjs`, the collector through `collect.mjs`, the cases through `selftest.mjs`; fresh facts through the narrowed `ctx.scan({ only, blocks: ["state", "activity"] })`, which skips the disk walk and returns no verdict; exit classes 0-3 as in inventory's threads file; saved dry runs under `plans/` in `ctx.stateDir`.
  - act3 plugs `park` into the operation seam this milestone defines and must not edit these files. Write the seam's module name and contract into the handoff.
  - life1 calls `plan - --json`, then `apply <id> --json`, and reads the per-row outcome described below. It sends `run_end: { head, record, agent }` per member and `{ head, record, record_checkout: true }` for the record checkout; this milestone verifies both.
  - view2 copies a block that runs `plan`; the copied form is act1's. Nothing here reads the page.
---
## Scope

You own the frame every change goes through and the first change: `plan` (always a dry run, saved under an id), `apply <id>` (re-checks every row on fresh evidence and does at most what the dry run showed), a per-repository lock, the journal order prepared -> act -> completed through the registry writer, `slim` (deletes only allowlisted rebuildable roots and discard files, contract C3), the verified end-of-run waiver, and each repository's `interrupted` list in the inventory.

## Why the frame and `slim` together

`slim` is the simplest change that exercises the whole frame - dry run, saved id, re-check, lock,
prepared-before-delete, completed - with nothing to preserve. `park` then adds only what is its
own. Milestone shape and sanity gate: `skills/threadmill/SKILL.md` -> "For planners". Contracts
C2 and C3: `.safe/confer/2026-11-13-2200-worktree-map-approach.md`. Shapes and codes:
`.safe/planning-worktree-map/areas/actions/artifacts/shapes.md`.

## Settled for the agent (engineering choices, already made)

- **Two calls, never a flag.** `plan <file|->` and `slim <path>...` only ever dry-run; `apply
  <id>` is the only verb here that deletes. Dry-run-first then holds for every caller by
  construction: the page, the terminal and the end-of-run command.
- **Saved dry runs** live under `plans/` in `ctx.stateDir` (beside the machine file, moved with it
  in tests), owner-only. Not the temp directory: it differs inside and outside an agent sandbox.
  An id applies once (`already-applied`). The saved file bounds what `apply` may do; it is never
  evidence.
- **Re-check, on every read.** At `plan` (one full single-worktree scan, so a size comes along
  once inv3 is in), then from the narrowed scan before `apply` prepares a row and again
  immediately before its first deletion. Refused: path identity or id changed, the
  row is the main checkout, missing, unregistered or the current session's, any block error, HEAD
  differs from `observed.head`, `isActive` yes or unknown, the caller's real working directory
  inside the target, a held lock, an interrupted operation on that worktree, a target set larger
  than the dry run's. Record age never refuses: the 30-day rule of decision 0101 decides what the
  page offers, not what an explicit request may do.
- **The end-of-run waiver** (decisions 0303 and 0502, merged and still asked of the owner; built
  under the recommendation: a finished member's folder goes right after its PR lands, mid-run
  included). The marker means the end of the work in that worktree - at the end of a run, or for
  one finished member mid-run (orchestrator ruling 4). Only a plan row carrying `run_end` gets
  it, and only once the marker is verified against the run's own record (orchestrator update 5):
  for a member, the agent file `agent`, read as committed at the HEAD of the record checkout
  `record` (record-directory names from the constants of `bin/lib/record-location.mjs`, no
  resolver), names this worktree's real path and its current branch and records a terminal
  status; for a record checkout (`record_checkout: true`, `record` equal to the row's path), the
  committed record at its HEAD holds no `run.json` and no agent file. Otherwise
  `run-end-unverified`. An uncommitted edit of an agent file counts for nothing, so a
  hand-written or agent-edited plan cannot claim the waiver. HEAD must equal `run_end.head` at
  every read. `isActive` is then asked with `waive: ["head-reflog", "index", "last-commit"]` and
  the live window `policy.live_within_minutes` (default 15) as its window parameter instead of
  `active_within_days` (orchestrator ruling 3). So a session, a member heartbeat or an
  uncommitted file written in the last 15 minutes still refuses, as do an operation in progress,
  a lock and every C1-C3 refusal - but a member that finished an hour ago does not. The marker
  and the plan's `by` are copied into every event. The page never writes it.
- **Journal order (C2).** Concrete targets checked -> one `prepared` line per worktree naming
  every target (long lists in chunks; no line near 1 MB) -> delete -> tracked state compared ->
  `completed`. A throw anywhere before the first deletion leaves everything in place.
- **Probe writability before `prepared`.** Agent sandboxes mount `.git/worktrees` read-only, so an
  operation started there fails halfway. Refuse `not-writable` up front instead.
- **The lock.** One acting run per repository: an exclusive-create entry under its own name in the
  registry directory prov1 exports, holding pid, host and start time. A lock whose process is provably
  gone on this host is reclaimed; "cannot tell" (a sandbox answers EPERM) counts as held.
- **The operation seam.** One descriptor per operation, found under `actions/**` by a well-known
  module name; `apply` dispatches on `action`; a missing descriptor is `op-unavailable`. Name it
  and write its contract into the handoff for act3.
- **Outcome per row**, text or `--json`: worktree id, path, action, `head` always, reasons as
  `[{ code, data }]`, and one of `slimmed` | `parked` | `refused` | `failed` (nothing removed) |
  `interrupted` (prepared and partly done; the `recover <op_id>` line is printed). The dry run's
  own JSON carries its id and, per row, what would happen or the refusal codes.
- **`interrupted` in the inventory.** A `repo`-scope collector (orchestrator ruling 1) that reads
  that repository's registry through prov1's reader and applies act1's fold; `repos[].interrupted`
  with op id, op, worktree id, path, prepared at and the full `recover <op_id>` command line built
  from `ctx.entry`. An unreadable registry makes the collector throw for that repository: an
  error block, never an empty list; other repositories are unaffected. view1 flattens the lists.
- **Mutation campaign, and why here.** `apply` deletes. The six mutations in `done_when` each
  remove one guard; a mutation that leaves the gate green is a finding to report.

## Traps

- **Remove-then-journal is what the spike's `slim-apply.mjs` did**, and the confer rejected it: on
  a full disk the journal append is the step most likely to fail, after the files are gone.
- **ENOSPC is the normal case for this tool.** The append fails, the deletion never starts.
- **Recursive removal must not follow symlinks.** The predicate guarantees none above the root;
  inside it, a link is removed as a link. Prove it on the fixture with a link pointing outside.
- **Sizes are upper bounds** (hard links, APFS clones). Say "up to" and never promise a number.
- **Read with `--no-optional-locks`** (the git runner does): a status call must not rewrite the
  index of a worktree it is only checking.
- **A plan is a request, not evidence** (C2). Nothing in it - not the verdict, not a size, not a
  target list - is trusted at apply.

## Cut

`--force` and every override; selectors by age or verdict; pruning of dry runs; a per-row
confirmation prompt (the two-call split is the confirmation).
