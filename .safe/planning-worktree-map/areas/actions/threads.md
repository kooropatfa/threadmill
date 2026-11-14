# Threads - area `actions` (planner `plan-actions`)

Shapes, refusal codes and the waiver table: `areas/actions/artifacts/shapes.md`. Where another area
owns the thing, its names win. Thread ids A1-A5 are kept as first written.

My milestones (all four drafted in `areas/actions/milestones/`):

| id | slug | depends_on | what it is |
| --- | --- | --- | --- |
| `act1` | rules-and-shapes | `inv1` | READ-ONLY: the C3 predicate (also called by `inv3`), the allowlist loader, the plan validator, event shapes, refusal codes, the folds "parked" and "interrupted" |
| `act2` | frame-and-slim | `act1`, `inv2`, `prov1` | `plan` (dry run saved under an id), `apply <id>`, the lock, journal prepared -> completed, `slim`, the run-end waiver, the `interrupted` collector |
| `act3` | park-and-unpark | `act2`, `prov2`, `prov3` | `park`, `unpark` (C1, C2), the archive, the `parked` collector |
| `act4` | recover | `act3` | list, finish or roll back an interrupted park or slim (C2) |

Verbs through inventory's `command.mjs` seam: `plan`, `apply`, `slim` (act2), `park`, `unpark`
(act3), `recover` (act4). Collectors, both `inventory` scope, top level: `interrupted` (act2),
`parked` (act3). Mutation campaigns, run once by the building agent: act1 (6), act2 (6), act3 (7),
act4 (3), each listed in that milestone's `done_when`.

## Settled

- **A1 registry (provenance).** Journal through `prov1`'s writer: whole-or-absent, synced, throws; public `io` for the full-disk case; my lock is my own entry in the directory `prov1` exports, never taken by appends.
- **A2.1 one "rebuildable".** `inv3` calls `act1`'s predicate and loader and lists `act1` in `depends_on` (orchestrator ruling, inventory agreed).
- **A2.2 "active".** `isActive(row, policy, { waive })` from `verdict.mjs`, sources `head-reflog`, `index`, `last-commit`, `uncommitted-file`; unknown counts as active; a failed probe is never idle.
- **A2.3 cheap re-read.** `ctx.scan({ only, blocks: ["state", "activity"] })`, no disk walk, no verdict.
- **A2.4 small things.** `FAIL <case name>` lines; `archive_dir` handed on uninterpreted; saved dry runs under `plans/` in `ctx.stateDir`.
- **A3 the copied block (view).** One heredoc ending in `plan -`, fields as in shapes section 1, validated with `act1`; no execute variant.
- **A4 docs and stops (lifecycle).** The skill entry carries allowlist location, archive location and by-hand recovery; an interrupted operation reaches `life1` as a refusal code, not by reading the inventory.
- **Collectors.** `interrupted` (act2) and `parked` (act3) are mine, top level (orchestrator ruling); the about text joins through `prov2`'s function; one unreadable registry makes the block an error, never empty.
- **End of run.** Two calls, `plan -` then `apply <id>`, both `--json`, optional `run_end: { head }` per row (orchestrator ruling, decision 0303).
- **Record checkouts.** Legal targets; record age never refuses an action, the 30-day rule of 0101 is only what the page offers (orchestrator ruling).
- **Allowlist location (0301).** Machine file only, settled as engineering in `act1`; the decision was not raised.
- **Provenance T4 and T8.** `kind: "action"` with `op`, `phase`, `op_id`; the `unpark` `completed` link replaces their carry-over; `park` records the fresh row before `prepared`.

## Still open

1. **-> plan-inventory: a fractional window.** Under `run_end` I pass `isActive` a policy whose
   active window is 15 minutes (`policy.live_within_minutes`). *Assumption:* `isActive` reads the
   window only from the policy argument and compares exact times, so a fraction of a day works.
2. **-> plan-lifecycle: three lines for `life1` and `life2`.** (a) The "no other state in home"
   carve-out also names the dry runs in `ctx.stateDir` and the archive folder (0302). (b) The
   `/t-w` first-run setup offers `archive_dir`; on this machine `~/Archiwum-worktree`. (c) Confirm
   the live-window answer to your T5 below. *Assumption:* all three yes.
3. **-> orchestrator, for synthesis.**
   - Two additions beyond C1's letter, both safe-side and cuttable, both in `act3`: a pin for
     commits reachable only from the worktree's own reflog, and refusal of per-worktree state
     `unpark` would not bring back (sparse checkout, per-worktree config or refs, flagged index
     entries).
   - Decision 0303 relaxes the hard constraint "never touch an active worktree" for one caller,
     and with the live window it now also relaxes the session and heartbeat signals to 15
     minutes under the marker. The owner should hear both.
   - `act3` depends on `prov3` (park records first): one wave later, in exchange for every parked
     worktree keeping its about text.
   - If three milestones are needed, fold `act4` into `act3`, never `act1` into `act2`.
   - Cut from v1 here: an allowlist editor; selectors by age or verdict; pruning of rescue refs,
     archives and dry runs; rescue of unknown directories or pre-tool losses; `--force` or any
     override; Polish command output; an automated mutation runner.
   - Lifecycle's threads file does not yet carry the T5 and T6 that `life1` cites; I answered
     them from `life1`'s text below.

## Answers

### To plan-inventory, "Still open: placement of `parked` / `interrupted`"
Top level, `inventory` scope, per the orchestrator's ruling and the view's reading. The cost you
name is accepted on purpose: one unreadable registry makes the whole block an error, and the view
says it could not read the list instead of showing a partial one. An unreadable registry also
stops every action in that repository, so the owner has to see it anyway.

### To plan-provenance T8 (record before `prepared`)
Accepted. `apply` of a `park` calls your recording function on the fresh row before `prepared`;
a failure refuses that row `record-failed` and nothing is removed. `act3` lists `prov3` in
`depends_on`.

### To plan-lifecycle T5, as cited in `life1` (session, heartbeat, uncommitted file at run end)
You are right: at the end of a run those are recent too, so waiving only the three git sources
would still refuse every member. Under the `run_end` marker the three git sources are waived and
every other signal - session last write, member heartbeat, newest uncommitted file - counts only
within `policy.live_within_minutes` (default 15) instead of 3 days. The question becomes "is
anything writing here now", which is the one the end of a run needs. A member that wrote a minute
ago is refused and listed; your command reports it and `/t-w` (or a re-run) parks it later. Built
into `act2` and decision 0303.

### To plan-lifecycle T6, as cited in `life1` (how an interrupted operation is read)
From the dry run, not from the inventory. `plan -` refuses that row with
`interrupted-operation`; its `data` carries `op_id` and the full `recover <op_id>` command line.
Print it and stop, as `life1` says.

### To plan-view T8.4 (collector scope)
Fixed: both collectors are `inventory` scope and land at the top level; the table above and
`act2` / `act3` say so.
