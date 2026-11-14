---
id: life1
slug: end-of-run
owns:
  - skills/threadmill/bin/lib/wtmap/lifecycle/**
  - skills/threadmill/references/safe-protocol.md
depends_on: [act3]
done_when: `node skills/threadmill/bin/worktree-map.mjs --selftest` passes with every case and mutation listed under `## Gate`, and `node skills/threadmill/bin/safe-selftest.mjs` still reports 0 FAIL.
out_of_scope:
  - Deleting a record or the coordination branch - parking removes a directory only (C5); everything the ritual lists as surviving stays.
  - Deciding that a PR has merged - the caller judges that (it needs `gh`), exactly as the ritual's green check does today; the command checks only what the record states.
  - Every check actions makes - HEAD, activity, the caller's own checkout, the agent file's branch and finished status, a record in use, an interrupted operation - this milestone passes act2's codes through and re-implements none of them.
  - Recording provenance at run end - prov2 reads deleted agent files from the record branch history; prov3's dispatch-time `born` is the only `born` call.
  - Runs that ended before this tool existed, planning runs never executed, worktrees a run created that no agent file names - the map shows them and the owner parks them from the page (decision 0101).
  - Deciding whether an escalation is resolved - no machine-readable marker exists; the caller names the resolved entries, and an unnamed one stays.
  - Finishing or rolling back an interrupted park - the command stops and prints the `recover` line (act4).
  - Steps 1, 4 and 5 of the ritual (the winding-down fold, the handoff removal, the beat tier) - they keep their existing tools.
  - SKILL.md, the skill entry, the alias, harness registration and every document besides this one ritual section - life2.
expected_coordination:
  - act3 - every directory goes through actions' two calls, `plan -` (a dry run that returns an id) and later `apply <id>`, both `--json`, where `park` is act3's operation; this milestone decides only WHICH and WHEN. Each item carries `run_end: { head, record, agent }` - the full commit OID the work ended on (below), the record checkout's absolute path, the member's agent file name - or `{ head, record, record_checkout: true }` for the record checkout. Record checkouts are legal targets. Never work around a refusal. A member parked earlier is recognised by the repo's `parked` list, act3's collector (code-review C3).
  - act2 - verifies each marker against the committed record (HEAD's committer time against the record commit that marked the member finished, C12), judges activity with its end-of-work rule (decision 0002), refuses the caller's own checkout, a record in use and an interrupted operation. Its codes are this command's per-worktree reasons, passed through unchanged. A member refused `active` or `busy` holds phase 2 back until a re-run parks it (C7); one refused for any other code is listed for the map - a correct outcome, not a bug to fix here.
  - inv1 - plug in through `command.mjs` and `selftest.mjs` under the lifecycle prefix; call `plan` and `apply` in-process with `ctx.run(verb, argv, stdin)`, which returns the CLI's JSON and exit class; take each worktree's id and `observed.head` from `ctx.scan({ only: path, light: true })`; save the phase-2 set under `plans/` in `ctx.stateDir` through `writeStateFile` (C8); use the fixture kit (a record checkout on its own branch, the real bin directory, the hermetic environment) and the git runner.
  - inv2 - `run.json` and the agent files are read through inv2's record reader at the record checkout's HEAD (fail-closed) with `FINISHED_STATUSES`; the `record` block's verdict is what makes a checkout a record checkout.
  - prov2 - its `liveness` collector is why a member that beat a minute ago is live, and its reading of deleted agent files from the record history is why the run's worktrees keep their provenance after the deletion commit.
  - life2 - points SKILL.md and the `/t-w` skill at this command. Hand it the final verb and flag spellings by thread when you finish.
---
## Scope

You own what happens when a run ends: one end-of-run command, dry run by default, that parks the worktrees the run's agent files name, removes the run-owned record files through the writer within the existing cleanup boundary, and, last, parks the record checkout. A one-member form parks one finished member mid-run (decision 0002). You decide which and when; actions decide whether. You also own the End-of-run section of `safe-protocol.md`.

## Why

Owner requirement R1: once a run is merged to its base, the agent removes its own leftovers, and
that is part of cleanup. Today the ritual removes record files and member worktrees and never the
record checkout; in one repo 50 of them stayed, 18.5 GB. Contract C5 of
`.safe/confer/2026-11-13-2200-worktree-map-approach.md` fixes how; decision 0002 says when a
finished member's folder goes: right after its PR lands, mid-run included, unless something wrote
there in the last 15 minutes. Milestone shape and sanity gate: `skills/threadmill/SKILL.md` ->
"For planners".

Which lines of the ritual change, and to what: `areas/lifecycle/artifacts/end-of-run-sections.md`,
sections 1 and 5. That table is the commitment; its wording is a proposal. Its six record-checkout
conditions shrink here to condition 6: the others are act2's checks.

No new owner question. R1 already puts parking inside the end-of-run cleanup, so the one existing
ask gains a third line and the same yes covers it.

## What the command does

One verb (working name `run-end`), three forms. Without `--apply` every form prints its plan and
changes nothing: which worktrees, their size as `plan` quotes it from the saved inventory, what
actions would refuse and why, which record paths, what survives, the run's base branch - and the
exact `--apply <id>` line, where the id is the dry run `plan` saved. The ritual's ask quotes that
output. With `--apply <id>` the command applies that dry run and plans nothing again.

| Form | Ritual step | Does |
|---|---|---|
| `run-end` | 2 and 3 | phase 1 (members), then phase 2 (records) |
| `run-end --checkout` | 6, the last step | phase 3 (record checkout) |
| `run-end --member <id>` | mid-run, when that member's PR has merged | phase 1 for that one member; never phase 2 or 3 |

1. **Members.** Every worktree an agent file of this run names (one, for `--member`) goes into ONE
   plan - per item `action: park`, the worktree id, repo, absolute path, `observed.head` (HEAD from
   a light read) and the `run_end` marker, with `by: { tool: "run-end", run: <run id> }` on the
   plan. The marker's `head` is NOT that light read (code-review C12): it is the tip of the branch
   the committed agent file names, resolved separately, so the marker states the commit the work
   ended on and act2 checks HEAD against it and against the record's finish. The run-wide form
   requires `run.json` to read `winding-down`, or it stops before planning with its own code. A
   refused worktree stays and is listed with act2's code. Branches stay. Each parked row is
   verified: its rescue `head` ref resolves to the HEAD sent.
   **Parked earlier (code-review C3).** The run-wide form skips a member whose agent-file path is gone AND
   whose original path has a `park` `completed` event in the registry - an entry of the repo's
   `parked` list matched on that path and the agent file's branch - and lists it as "parked
   earlier". A gone path without that event is not skipped: it stops the command before phase 2
   (exit 1, the member and its path named). An error block for `parked` is a stop (exit 3), never
   "not parked".
2. **Records.** One commit through `safe-write.mjs` deleting the run-owned set the ritual already
   names: `agents/*`, `threads/*`, `approvals/*`, `checklist.md`, `run.json`, and the escalation
   entries the caller named as resolved. Nothing else. It runs after phase 1's `apply` returned,
   because act2 verifies each marker against the agent files at the record's HEAD.
   **Phase 2 waits for refused members (C7).** It runs only once every member is parked, parked
   earlier, or refused for a reason waiting cannot change - every code except `active` (a live
   signal) and `busy` (the lock); members refused that way are listed for the map with their
   code. Otherwise
   phase 2 does not run, every agent file and `run.json` stay, and the command exits 1 with
   "re-run `run-end` in 15 minutes" and the names. Nothing promises a re-run after phase 2: the
   agent files a re-run would need are gone by then.
   **The apply step deletes exactly what the dry run showed (C8).** The dry run saves the phase-2
   set with its id, beside act2's saved park rows, through inv1's `writeStateFile`: each exact
   path with its blob at the record's HEAD, and the escalation names given. `--apply <id>` deletes
   only saved paths that still exist with the same blob. A path changed or added since the dry
   run (a thread file that landed in between) is reported, not deleted.
3. **Record checkout.** This command's one condition of its own: every commit since the
   winding-down fold was made by this cleanup, judged by content. Then the same two calls with the
   record-checkout marker, whose `head` is the last commit that condition judged (not a light
   read); act2 refuses the caller's own checkout and a record another run uses. After the park
   the command checks the pin and the ancestry of the last `run.json` commit, and prints the
   `unpark` line.

An `interrupted-operation` refusal in the dry run stops the whole command before phase 2 and
prints the `recover <op_id>` line from the refusal's data. Exit classes are inventory's: 0 done;
1 done as far as it could, something stayed - members refused and listed, and when phase 2 was
held back the output says why and what to run next (the caller reports it and does not go on to
the ritual's later steps until phase 2 has run); 2 usage or environment; 3 stopped before changing
anything.

## Engineering choices made here

- A command, not prose. An agent drops a hop written in a runbook; fifty checkouts are the proof.
- Verbs in-process, bins spawned. `plan` and `apply` run through `ctx.run`, so their JSON and exit
  classes are the contract. `safe-write.mjs` and `safe-resolve.mjs` are bins, which a lib may not
  import: they are spawned under `process.execPath` with the hermetic environment the context
  hands over. Nothing is looked up on `PATH`.
- The dry run is actions' dry run, so the owner sees actions' refusals and sizes before he says
  yes, and the yes applies exactly what he saw.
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
- **Deleted paths in the writer commit.** Name every path; never `-A`. `--stage` has dropped a
  lone new file silently on git 2.45 before.
- **Stay inside the one `##` section** of `safe-protocol.md` and add no heading: the
  paragraph-position audits S118 and S122 read it. The word for the pre-rebrand orchestrator must
  not appear in a reference document (S90). Open PR #63 rewrites `safe-protocol.md`; if it lands
  first, find the section by its heading and keep the first ask line verbatim from what `main`
  holds then.
- **A lib may not print, exit or read argv** (`references/bin-architecture.md` section 2). Write
  through the context the entry hands you and return the exit class.

## Gate

The lifecycle cases load through inventory's `--selftest`, so the gate reads everything under
`bin/lib/wtmap/lifecycle/`; they also read `references/safe-protocol.md`, which is why
`safe-selftest.mjs` is the second gate.

Fixture: the sections sketch, section 5, with two changes. The members committed minutes before
the case runs, and each one's finish was committed to the record after its last commit (act2
compares committer times, C12); their beat files, beacon mirrors and agent-file heartbeats are
older than 15 minutes; one variant member's beat file was written a minute ago.

Cases:

1. Without `--apply`, every form prints its plan and the `--apply <id>` line and changes no
   repository.
2. `run-end --apply <id>` parks every worktree the run's agent files name, except the member that
   beat a minute ago, which stays and is listed with act2's `active` code; each parked row's
   rescue `head` ref resolves to the HEAD sent. Phase 2 does not run: every agent file and
   `run.json` stay, and the command exits 1 with the re-run line and that member's name (C7). A
   re-run after its beat is older than 15 minutes lists the others as "parked earlier", parks it,
   and runs phase 2 (code-review C3).
3. Exactly the run-owned record paths are removed in one `safe-write.mjs` commit whose diff lists
   exactly the expected deletions, while `backlog/`, `field-defaults.yml`, a released lock
   tombstone and an escalation the caller did not name survive.
4. The one-member form parks exactly that member while `run.json` still reads `running`, and
   removes no record file.
5. The checkout form parks the record checkout, the commit that last carried `run.json` is
   reachable from its rescue `head` ref, and the `unpark` line is printed.
6. The foreign worktree no agent file names is in no plan; the run-wide form on a run that is not
   winding down stops before any plan with this command's code; a record checkout with a later
   commit by another writer is refused with this command's code.
7. act2's refusals reach the output under act2's codes: the checkout the caller stands in, a
   member whose agent file is not finished, a record checkout another run uses.
8. An interrupted operation on one member stops the command before any record path is deleted
   and prints its `recover` line.
9. The End-of-run section of `references/safe-protocol.md` names the command and still carries
   the first line of the ask and the `Surviving:` line verbatim (`references/handoffs.md` quotes
   the first).
10. A member whose agent-file path is gone and that has a `park` `completed` event is skipped and
    listed as "parked earlier", and phase 2 runs; a member whose path is gone with no such event
    stops the command before phase 2 with exit 1 and its name (code-review C3).
11. A member refused for a code waiting cannot change (an agent file that is not finished) is
    listed with that code, and phase 2 still runs (C7).
12. A thread file that lands in the record between the dry run and `--apply <id>` survives the
    phase-2 commit and is reported; a saved path whose blob changed in between is reported, not
    deleted (C8).

Mutations - each must turn a case red; run once by the building agent and listed in its handoff.
A mutation that leaves the harness green is a finding to report, not one to drop:

1. take worktrees from git's own list instead of from the agent files;
2. widen the deletion set by one path (a lock tombstone, `backlog/`, `field-defaults.yml`);
3. drop the `winding-down` condition from the run-wide form;
4. drop the "no commit by another writer" condition from the checkout form.

These four are what keep the `run_end` marker, which only this command attaches, off anything that
is not this run's finished work. Not gated, and said so: whether the wording of the ritual reads
well. That is review.

## Cut

A harness file of its own (inventory's shared `--selftest` loads the cases). Retroactive cleanup of
the 50 existing checkouts (the page does that). A check that PRs are merged. Any wait-and-retry
loop inside the command: a member refused `active` or `busy` ends it with the re-run line (C7),
and one refused for a reason waiting cannot change is listed and parked later from `/t-w`. A
`born` call at run end.
