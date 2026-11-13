---
id: life1
slug: end-of-run
area: lifecycle
owns:
  - skills/threadmill/bin/lib/wtmap/lifecycle/*.mjs
  - skills/threadmill/references/safe-protocol.md
depends_on:
  - inv1
  - act3
  - prov3
done_when: Running `node skills/threadmill/bin/worktree-map.mjs --selftest` exits 0 with 0 FAIL and its lifecycle cases prove on a hermetic fixture of one finished run that the end-of-run command changes nothing without its apply flag; that with it every worktree the run's agent files name is recorded and then parked, exactly the run-owned record paths are removed in one `safe-write.mjs` commit while `backlog/`, `field-defaults.yml`, a released lock tombstone and an escalation the caller did not name survive, and the record checkout is parked last with the commit that last carried `run.json` reachable from its rescue head ref; that a foreign worktree, a worktree no longer on its recorded branch, the checkout the caller stands in, a run that is not winding down and a record checkout where another run is recorded are each left untouched under this command's own reason code; that each of the six wrong-target mutations named in this document turns a case red; and that the End-of-run section of `references/safe-protocol.md` names the command - while `node skills/threadmill/bin/safe-selftest.mjs` still reports 0 FAIL.
out_of_scope:
  - Deleting a branch, pushing, or deleting a record - parking removes a directory only (C4, C5); the coordination branch and everything the ritual lists as surviving stay.
  - Removing a worktree in the middle of a run, as soon as its PR merges (open PR #53) - decision 0502; the end of the run is the only trigger here.
  - Runs that ended before this tool existed, and planning runs that were never executed - they appear in the map and are parked from the page (R3, decision 0101).
  - park, unpark, the journal, the registry, the verdict and what counts as active - this milestone calls the public verbs of actions and provenance and re-implements none of them.
  - Worktrees a run created that no agent file names (collection throwaways, spikes) - not provably the run's, so never touched.
  - Deciding whether an escalation is resolved - no machine-readable marker exists; the caller names the resolved entries, and an unnamed one stays.
  - Steps 1, 4 and 5 of the ritual (the winding-down fold, the handoff removal, the beat tier) - they keep their existing tools.
  - Sparse record worktrees and any change to how a record checkout is created - deferred by the confer.
  - SKILL.md, the skill entry, the alias, harness registration and every document besides this one ritual section - life2.
expected_coordination:
  - act3 - every directory is removed by its `park` then `apply`; this milestone decides only WHICH and WHEN. Lifecycle thread T1 is load-bearing - as drafted, a worktree committed to within three days and a record checkout younger than thirty are refused, which is every target at the end of a run. Never work around a refusal; if the end-of-run attestation is missing when you start, stop and escalate.
  - inv1 - you plug in through `command.mjs` and `selftest.mjs` under the lifecycle prefix and use its fixture kit, its git runner and its single-worktree scan (sizes). Thread T2 settles how one command calls another area's verb.
  - prov3 - its recording verb runs for every run-owned worktree before the cleanup commit deletes the agent files (provenance T5, lifecycle T3). Take the spelling from a thread; do not read its code.
  - life2 - points SKILL.md and the planning skill at this command. Hand it the final verb and flag spellings by thread when you finish.
  - Decision 0501 changes when the ask happens and whether parking waits for a yes; decision 0502 changes whether a mid-run trigger exists. Build under the recommended options and keep the ask's wording in one place.
  - safe-selftest.mjs is not yours - its S94 fails any file under bin/** that imports or names the record resolver or spells the three record-dir names. A red there is a thread to life2, the file's one owner in this plan, never an edit.
---
## Scope

You own what happens when a run ends: one end-of-run command (dry run by default) that records and parks the worktrees the run's agent files name, removes the run-owned record files through the writer inside the existing cleanup boundary, and parks the record checkout last, only when no other run uses it and the caller stands elsewhere. You also own the End-of-run ritual section of `safe-protocol.md` that calls it, and the selftest cases that prove both.

## Why

Owner requirement R1: once a run is merged to its base, the agent removes its own leftovers, and
that is part of cleanup. Today the ritual removes record files and member worktrees and never the
record checkout; in one repo 50 of them stayed, 18.5 GB. Contract C5 of
`.safe/confer/2026-11-13-2200-worktree-map-approach.md` fixes how. Milestone shape and sanity
gate: `skills/threadmill/SKILL.md` -> "For planners".

Which lines of the ritual change, and to what: `areas/lifecycle/artifacts/end-of-run-sections.md`,
sections 1 and 5. That table is the commitment; its wording is a proposal.

## What the command does

One verb (working name `run-end`). Without its apply flag it prints the plan - which worktrees,
their size when the scan has one, which record paths, what survives, the run's base branch - and
changes nothing. The ritual's question to the owner quotes that output.

With the apply flag, three phases. Each is safe to run again after an interruption.

1. **Members.** For every worktree an agent file names: record it (provenance's verb), then park
   it (actions' `park`, then `apply`). A worktree that is refused stays and is listed with the
   reason code. Branches stay.
2. **Records.** One commit through `safe-write.mjs` deleting the run-owned set the ritual already
   names: `agents/*`, `threads/*`, `approvals/*`, `checklist.md`, `run.json`, and the escalation
   entries the caller named as resolved. Nothing else. Refused while a worktree named by an agent
   file is still unrecorded.
3. **Record checkout.** Parked only when all six conditions in the sections sketch hold. After the
   park the command checks the pin and prints the `unpark` line.

Phases 1 and 2 run only when the record says the run is over: `run.json` reads `winding-down` (or
there is no `run.json`, the single-member case) and every agent file has a terminal status. That
is what stops a mistyped command from cleaning a live run.

## The gate and its reach

The lifecycle cases load through inventory's `--selftest`, so the gate reads everything under
`bin/lib/wtmap/lifecycle/`. They also read `references/safe-protocol.md` and assert that the
End-of-run section names the command and still carries the first line of the ask and the
`Surviving:` line verbatim (`references/handoffs.md` quotes the first). `safe-selftest.mjs` is
named in `done_when` because its paragraph-position audits (S118, S122) read the same document.

The fixture is in the sections sketch, section 5. The six mutations, each of which must turn a
case red:

1. Take worktrees from git's own list instead of from the agent files.
2. Drop the check that a worktree is still on the branch its agent file records.
3. Widen the deletion set by one path (a lock tombstone, `backlog/`, `field-defaults.yml`).
4. Drop "no `run.json` in the record" from the record-checkout rule.
5. Drop the caller-inside check.
6. Drop the winding-down and terminal-status condition.

Mutation 5 hides behind `park`'s own refusal (it will not remove the directory its caller stands
in) unless the case asserts THIS command's reason code and that `park` was never called for the
target. Assert both, and do the same for any other refusal `park` turns out to duplicate. A
mutation that leaves the harness green is a finding to report, not a mutation to drop.

Not gated, and said so: whether the wording of the ritual reads well. That is review.

## Engineering choices made here

- A command, not prose. An agent drops a hop written in a runbook; fifty checkouts are the proof.
- The record is located by spawning `safe-resolve.mjs` at read intent, so `SAFE_WORKTREE` and the
  declared record are honoured the way the writer honours them.
- The records phase passes the base branch to the writer explicitly and the dry run prints it:
  once `run.json` is deleted, a writer call without `SAFE_BASE` dies, and the ritual's next step
  (removing the handoff) is such a call. The ritual text says to export it before step 3.
- No green check here. Whether every PR is merged is the ritual's judgement (it needs `gh`); the
  command checks only what the record states.
- A refusal is an exit class, not an error: the caller reports the leftover and goes on.

## Pitfalls

- **A detached record checkout has no branch holding its commits.** The rescue `head` ref is the
  only thing keeping them. Verify it from `park`'s result; never assume it.
- **The writer does not bring a per-run record checkout back.** It re-creates the default `_safe`
  only. The recovery the command prints is `unpark`, nothing else.
- **`git add` with a deleted path** works only for paths named one by one. Never `-A`, and name
  the escalation files individually.
- **Stay inside the one `##` section** of `safe-protocol.md` and add no heading. The word for the
  pre-rebrand orchestrator must not appear in a reference document (S90).
- **A lib may not print, exit or read argv** (`references/bin-architecture.md` section 2). Write
  through the context the entry hands you and return the exit class.

## Cut

A harness file of its own (inventory's shared `--selftest` loads the cases). Mid-run retirement.
Retroactive cleanup of the 50 existing checkouts. A check that PRs are merged.
