---
id: life1
slug: end-of-run
area: lifecycle
owns:
  - skills/threadmill/bin/lib/wtmap/lifecycle/**
  - skills/threadmill/references/safe-protocol.md
depends_on:
  - inv1
  - act3
  - prov3
done_when: Running `node skills/threadmill/bin/worktree-map.mjs --selftest` exits 0 with 0 FAIL and its lifecycle cases prove on a hermetic fixture of one finished run, whose members committed minutes earlier and last beat more than the 15-minute live window ago, that the end-of-run command changes nothing without its apply flag; that with it every worktree the run's agent files name is recorded and then parked under a `run_end` marker naming the record checkout and its agent file, except a member that beat a minute ago, which is recorded, left in place and listed with actions' `active` code; that exactly the run-owned record paths are removed in one `safe-write.mjs` commit while `backlog/`, `field-defaults.yml`, a released lock tombstone and an escalation the caller did not name survive, the one-member form parks exactly that member and removes no record file, and the checkout form parks the record checkout with the commit that last carried `run.json` reachable from its rescue head ref; that a foreign worktree, a worktree no longer on its recorded branch, the checkout the caller stands in, a run that is not winding down, a member that is not finished, and a record checkout where another run is recorded or another writer has committed are each left untouched under this command's own reason code, and an interrupted operation on one member stops the command before any record path is deleted, printing its `recover` line; that each of the seven wrong-target mutations named in this document turns a case red; and that the End-of-run section of `references/safe-protocol.md` names the command - while `node skills/threadmill/bin/safe-selftest.mjs` still reports 0 FAIL.
out_of_scope:
  - Deleting a branch, pushing, or deleting a record - parking removes a directory only (C4, C5); the coordination branch and everything the ritual lists as surviving stay.
  - Deciding that a PR has merged - the caller judges that (it needs `gh`), exactly as the ritual's green check does today; the command checks only what the record states.
  - Runs that ended before this tool existed, and planning runs that were never executed - they appear in the map and are parked from the page (R3, decision 0101).
  - park, unpark, the journal, the registry, the verdict and what counts as active - this milestone calls the public verbs of actions and provenance and re-implements none of them.
  - Worktrees a run created that no agent file names (collection throwaways, spikes) - not provably the run's, so never touched.
  - Deciding whether an escalation is resolved - no machine-readable marker exists; the caller names the resolved entries, and an unnamed one stays.
  - Finishing or rolling back an interrupted park - the command stops and prints the `recover` line; recovery is the actions area's verb and the owner's call.
  - Steps 1, 4 and 5 of the ritual (the winding-down fold, the handoff removal, the beat tier) - they keep their existing tools.
  - Sparse record worktrees and any change to how a record checkout is created - deferred by the confer.
  - SKILL.md, the skill entry, the alias, harness registration and every document besides this one ritual section - life2.
expected_coordination:
  - act3 - every directory is removed by actions' two calls, `plan -` on stdin (always a dry run, returns an id) then `apply <id>`, both with `--json`; this milestone decides only WHICH and WHEN. Each item it sends carries `run_end: { head, record, agent }` - the full HEAD OID, the record checkout's absolute path and the member's agent file name - or `{ head, record, record_checkout: true }` for the record checkout. act2 verifies the marker against the committed record (`run-end-unverified` otherwise), waives the three git activity signals and judges the session, heartbeat and uncommitted-file signals against the 15-minute live window (orchestrator ruling 3). Record checkouts are legal targets. Never work around a refusal.
  - act2 - thread T5 is closed by orchestrator ruling 3: a session, a heartbeat or an uncommitted file written within the live window still refuses. Such a member is recorded, refused and listed, and parked later from `/t-w` or by a re-run - a correct outcome, not a bug to fix here. A row refused `interrupted-operation` in `plan`'s dry run stops the whole command before phase 2 and prints the `recover <op_id>` line from the refusal's data (actions A4.2).
  - inv1 - you plug in through `command.mjs` and `selftest.mjs` under the lifecycle prefix, call other areas' verbs by spawning `ctx.entry` with `ctx.scopeArgv` and `ctx.env` under `process.execPath`, take each worktree's id (and size, once inv3 is in) from a full `ctx.scan({ only: <path> })`, and use the fixture kit (it hosts a record checkout on its own branch and the real bin directory) and the git runner.
  - prov3 - `born <absolute path> --facts - --run <run id> --json`, the agent file on stdin as the facts, runs for every run-owned worktree before any park and, in the run-wide form, once more for the record checkout with `role: record-checkout`, all before the commit that deletes `run.json` and the agent files. Idempotent; any exit but 0 stops the command before phase 2 with the agent files intact. Spelling from provenance's answer to lifecycle T3; do not read its code.
  - life2 - points SKILL.md and the `/t-w` skill at this command. Hand it the final verb and flag spellings by thread when you finish.
  - Decisions 0303 and 0502, merged and still asked of the owner (open PR #53) - built under the recommendation, a finished member's folder goes right after its PR lands, mid-run included: the one-member form exists and its marker means the end of the work in that worktree (orchestrator ruling 4). The other answers are patches listed in the plan's synthesis. Keep the ask's wording in one place.
  - inv2 - the record-checkout conditions 2-5 (no `run.json`, no unfinished agent file, no held or suspect lock, no writer in progress or uncommitted record path) are read from the `record` block of a fresh full `ctx.scan({ only })`, the same facts the map's offer uses (decision 0101, C5); conditions 1 and 6 stay this command's own.
  - safe-selftest.mjs is not yours - its S94 fails any file under bin/** that imports or names the record resolver or spells the three record-dir names. A red there is a thread to life2, the file's one owner in this plan, never an edit.
---
## Scope

You own what happens when a run ends: one end-of-run command (dry run by default) that records and parks the worktrees the run's agent files name, removes the run-owned record files through the writer within the existing cleanup boundary, and, last, parks the record checkout only when no other run uses it and the caller stands elsewhere. A one-member form parks one finished member mid-run (decision 0502). You also own the End-of-run section of `safe-protocol.md` and its cases.

## Why

Owner requirement R1: once a run is merged to its base, the agent removes its own leftovers, and
that is part of cleanup. Today the ritual removes record files and member worktrees and never the
record checkout; in one repo 50 of them stayed, 18.5 GB. Contract C5 of
`.safe/confer/2026-11-13-2200-worktree-map-approach.md` fixes how. Milestone shape and sanity
gate: `skills/threadmill/SKILL.md` -> "For planners".

Which lines of the ritual change, and to what: `areas/lifecycle/artifacts/end-of-run-sections.md`,
sections 1 and 5. That table is the commitment; its wording is a proposal.

No owner decision is raised for the ask itself. R1 already puts parking inside the end-of-run
cleanup, so the one existing ask gains a third line and the same yes covers it. (An earlier draft
named a decision `0501` for this; it was never written and is not needed.)

## What the command does

One verb (working name `run-end`), three forms. Without its apply flag every form prints its plan
and changes nothing: which worktrees, their size when the scan has one, what actions' dry run
would refuse and why, which record paths, what survives, the run's base branch. The ritual's ask
quotes that output.

| Form | Ritual step | Does |
|---|---|---|
| `run-end` | 2 and 3 | phase 1 (members), then phase 2 (records) |
| `run-end --checkout` | 6, the last step | phase 3 (record checkout) |
| `run-end --member <id>` | mid-run, when that member's PR has merged | phase 1 for that one member; never phase 2 or 3 |

1. **Members.** For each worktree an agent file names: check it (below), record it with `born`
   (the agent file is the facts; the path made absolute), then build ONE plan for all of them - per item `action:
   park`, the worktree id, repo, absolute path, `observed.head` (the HEAD read now) and
   `run_end` (that HEAD, the record checkout's path, the agent file's name), and `by: { tool: "run-end", run: <run id> }` on the plan - and send it to actions'
   `plan -`, then `apply <id>`. A refused worktree stays and is listed with its reason code.
   Branches stay. Each parked row is verified: its rescue `head` ref resolves to the HEAD sent.
   The run-wide form also runs `born` for the record checkout (`role: record-checkout`, run,
   branch, path) while `run.json` still names the run (provenance T7).
2. **Records.** One commit through `safe-write.mjs` deleting the run-owned set the ritual already
   names: `agents/*`, `threads/*`, `approvals/*`, `checklist.md`, `run.json`, and the escalation
   entries the caller named as resolved. Nothing else. Runs only after phase 1 recorded every
   worktree an agent file names, parked or not.
3. **Record checkout.** Parked only when all six conditions in the sections sketch hold, each read
   fresh (2-5 from inv2's `record` block). Same two calls, same marker. After the park the command checks the pin and the ancestry
   of the last `run.json` commit, and prints the `unpark` line.

Checks before a member is touched: it is named by an agent file of this run; its agent file has a
terminal status; for the run-wide form `run.json` reads `winding-down` (or there is no `run.json`,
the single-member case); the worktree is still on the branch its agent file records; the caller
does not stand in it. An `interrupted-operation` refusal in actions' dry run stops the whole
command. These are what stop a mistyped
command from cleaning a live run, and they are what keep the `run_end` waiver off anything that is
not this run's finished work.

Exit classes are inventory's: 0 done; 1 done, something refused (the caller reports the leftover
and goes on); 2 usage or environment; 3 stopped before changing anything.

## The gate and its reach

The lifecycle cases load through inventory's `--selftest`, so the gate reads everything under
`bin/lib/wtmap/lifecycle/`. They also read `references/safe-protocol.md` and assert that the
End-of-run section names the command and still carries the first line of the ask and the
`Surviving:` line verbatim (`references/handoffs.md` quotes the first). `safe-selftest.mjs` is
named in `done_when` because its paragraph-position audits (S118, S122) read the same document.

The fixture is in the sections sketch, section 5, with one change (orchestrator ruling 3): the
members' heartbeats and session writes are older than the live window, and one variant member
beat a minute ago and must be refused and listed. The seven mutations, each of which must turn a
case red:

1. Take worktrees from git's own list instead of from the agent files.
2. Drop the check that a worktree is still on the branch its agent file records.
3. Widen the deletion set by one path (a lock tombstone, `backlog/`, `field-defaults.yml`).
4. Drop "no `run.json` in the record" from the record-checkout rule.
5. Drop the caller-inside check.
6. Drop the status condition - winding-down plus terminal for the run-wide form, the named
   member's terminal status for the one-member form (two cases).
7. Drop the "no commit by another writer" condition from the record-checkout rule.

Mutations 5 and 6 can hide behind actions' own refusals (the caller-inside refusal; a live
heartbeat). Each case therefore asserts THIS command's reason code and that `plan` was never
called for the target. Do the same for any other refusal actions turns out to duplicate. A
mutation that leaves the harness green is a finding to report, not a mutation to drop.

Not gated, and said so: whether the wording of the ritual reads well. That is review.

## Engineering choices made here

- A command, not prose. An agent drops a hop written in a runbook; fifty checkouts are the proof.
- Spawn, never import. Actions' and provenance's verbs are run as `process.execPath ctx.entry
  <verb> ...`, so their JSON and exit classes are the contract. Nothing is looked up on `PATH`.
- The dry run calls actions' `plan -` too, so the owner sees actions' refusals before he says yes.
  `apply` is reached only with the apply flag.
- The record is located by spawning `safe-resolve.mjs` at read intent, so `SAFE_WORKTREE` and the
  declared record are honoured the way the writer honours them.
- Phase 2 passes the base branch to the writer explicitly and the dry run prints it: once
  `run.json` is deleted, a writer call without `SAFE_BASE` dies, and the ritual's next step (the
  handoff removal) is such a call. The ritual text says to export it before step 3.
- "Another writer committed" is judged by content: every commit after the winding-down fold
  either only deletes paths of the run-owned set or only touches `docs/handoffs/`. Anything else,
  a mirrored commit from another machine included, refuses step 6.
- The ask: no new question. The third line of the existing ask names the parking.

## Pitfalls

- **Unparseable output is a stop, not "nothing to park".** A missing field or non-JSON from
  `plan` or `apply` ends the command with exit 3 before phase 2. The spike's swallowed ENOENT is
  the precedent.
- **A detached record checkout has no branch holding its commits.** The rescue `head` ref is the
  only thing keeping them. Verify it from `apply`'s result and `git rev-parse`; never assume it.
- **The checkout form must be the ritual's last step.** Any writer call after it re-creates the
  default `_safe` (on the existing branch: the writer uses `-B` only when the branch is missing),
  undoing the park. A per-run record checkout is never re-created; the recovery the command prints
  is `unpark`, nothing else.
- **Deleted paths in the writer commit.** Name every path; never `-A`. A case asserts that the
  commit's diff lists exactly the expected deletions, because `--stage` has dropped a lone new
  file silently on git 2.45 before.
- **Stay inside the one `##` section** of `safe-protocol.md` and add no heading. The word for the
  pre-rebrand orchestrator must not appear in a reference document (S90). Open PR #63 rewrites
  `safe-protocol.md` (+103 -105); if it lands first, find the section by its heading and keep the
  first ask line verbatim from what `main` holds then.
- **A lib may not print, exit or read argv** (`references/bin-architecture.md` section 2). Write
  through the context the entry hands you and return the exit class.

## Cut

A harness file of its own (inventory's shared `--selftest` loads the cases). Retroactive cleanup of
the 50 existing checkouts (the page does that). A check that PRs are merged. Any wait-and-retry
loop for refused members: the command lists them and `/t-w` parks them later.
