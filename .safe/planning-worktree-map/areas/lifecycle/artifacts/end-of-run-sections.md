# End of run - exactly which sections change, and to what

Sketch for decision `0502` and for both lifecycle milestones. Written under the recommended
options. The section boundaries are the commitment; the wording is a proposal for the executing
agent. Command spellings are working names (`run-end`, `--checkout`, `--member`, the apply flag)
until `life1` fixes them. Revised 2026-11-14 after actions, inventory and provenance answered
lifecycle threads T1-T3.

Line numbers refer to `main` at `098b481`.

## 1. `skills/threadmill/references/safe-protocol.md` (milestone `life1`)

ONE section: `## End-of-run ritual — cleaning the safe` (lines 835-874). Nothing above the heading,
nothing from `## Forking off a run branch` on. No heading is added, so the paragraph-position
audits in `safe-selftest` (S118, S122) keep reading the same structure.

| Part of the section | Today | After |
|---|---|---|
| Trigger paragraph | asks when the last milestone flips `done`; never cleans automatically | unchanged |
| The six green preconditions | checklist, agents done, PRs merged, threads, locks, escalations | unchanged |
| Before the ask | nothing | two sentences: take the numbers from the command's dry run, never by hand; export `SAFE_BASE=<run.json.base_branch>` now, because from step 3 on `run.json` no longer answers and every later writer call would die |
| The ask (quoted block) | two lines: the question, then `Surviving: ...` | the same two lines verbatim, plus a third: `Parking: <K> worktrees of this run (<size>) - work kept under rescue refs, unpark restores any.` |
| Step 1 | fold `winding-down`, own commit | unchanged |
| Step 2 | "Branch/worktree teardown per agent via `superpowers:finishing-a-development-branch`" | `run-end` with the apply flag: record, then park, every worktree this run's agent files name that was not already parked mid-run. Branches stay. A refused worktree stays and is listed with its reason; a member whose session ended minutes ago may be among them (thread T5) and is parked later from `/t-w`. The checkout the caller stands in is never parked |
| Step 3 | one commit deleting `agents/*`, `threads/*`, `approvals/*`, `checklist.md`, resolved escalations, `run.json` | the same set, the same single commit, made by the same `run-end` call through `safe-write.mjs`. The caller names the resolved escalations; an unnamed one stays. Runs only after every worktree named by an agent file was recorded |
| Step 4 | handoff ritual, own commit | unchanged |
| Step 5 | `rm -rf` the run's `local_beats_dir` | unchanged |
| Step 6 | does not exist | `run-end --checkout` with the apply flag, from another checkout, as the LAST step: any writer call after it would re-create the default checkout. Lists when it refuses, says a refusal is a correct outcome, and that the command prints the `unpark` line |
| "Lock tombstones survive, period." | as is | unchanged, plus one sentence: parking removes a directory, never a record - the coordination branch and everything listed as surviving stay |
| Interrupted cleanup | "stays detectable on the next boot" (step 1) | one added sentence: every phase is safe to run again; re-run them in order |

The first line of the ask stays byte-identical on purpose: `references/handoffs.md` (line 267) and
`SKILL.md` quote it, and neither needs an edit for it.

### When step 6 refuses (the "no other run uses it" rule, contract C5)

The record checkout is parked only when ALL six hold. Each is read fresh, immediately before the
call:

1. The caller's real working directory is outside the checkout, and the checkout is not the main
   clone.
2. No `run.json` in the record (step 3 removed this run's; one that is present belongs to a run
   opened since, or the cleanup did not finish).
3. No agent file with a non-terminal status.
4. No lock in state `held` or `suspect` (a `released` tombstone is fine and stays).
5. No writer in progress (the record's write-lock directory is absent) and no uncommitted change
   under the record.
6. Every commit on the checkout since step 1's commit was made by this cleanup, judged by content:
   it only deletes paths of the run-owned set, or only touches `docs/handoffs/` (step 4). Anything
   else - a mirrored commit from another machine included - means somebody is writing here.

Each of these is this command's own check, read before actions' `plan` is called. The `run_end`
marker the command then attaches (decision 0303) waives only the HEAD reflog entry, the index and
the last commit, and only for targets these checks let through.

After the park: the rescue `head` ref resolves to the HEAD read before the call, and the commit
that last carried `run.json` is its ancestor. That is "the pinned record keeps the pre-cleanup
audit history".

Stated limit: a planning run that sits idle in the same checkout leaves no trace these six can
see. Nothing of it is lost - its record is on the branch and under the pin - and `unpark` brings
the directory back. The command prints that line every time.

## 2. `skills/threadmill/SKILL.md` (milestone `life2`)

Seven sentences. No other line. Located by content on `main` at `098b481`; open PR #63 rewrites
this file into a router and moves phase detail to `references/phases.md` - if it lands first, each
sentence is found in its new home and that file is claimed by thread.

| Where | Today | After |
|---|---|---|
| `## Hard rules`, last bullet | the CLAUDE.md self-install is "the ONE write outside the repo and its worktrees"; "no other state in `~/home`" | a second, named carve-out: the worktree map's own files outside the repo - its machine file (written only after the owner agreed on a first run), its state directory (the page and the saved inventory from view, the saved dry runs from actions) and its archive; locations in `references/worktree-map.md`. Needed in every option of `0301` and `0302`: the state directory lives outside the repo regardless; the two decisions only change which files the clause lists |
| `## What this skill explicitly does NOT do`, last bullet | "the only home write is the consented, idempotent CLAUDE.md self-install" | the same carve-out, one clause |
| `## The run handoff — resume contract`, the clause "Threadmill keeps no local state outside the repo and its sibling worktrees" | absolute | the same clause plus "except the worktree map's own files (Hard rules)". Found while reconciling; the earlier draft named only two sentences |
| `### Phase 2`, the paragraph "Multi-agent run — the orchestrator creates the Peasant's worktree", its last sentence (the bookkeeping list) | stamps the agent file and passes `SAFE_BEATS_DIR` | the list gains "and records the worktree's birth", pointing at `references/launch-modes.md` -> Dispatch bookkeeping. No verb is named (asked for by the provenance area) |
| `### Phase 2`, after that paragraph (decision `0502`, `fold-in`) | nothing | one sentence from PR #53: before `git worktree add`, a low free-space reading means reclaim first through `/t-w`; never remove another session's workspace to make room |
| `### Phase 6`, last sentence | "When the user is done with the branch, use `superpowers:finishing-a-development-branch` for cleanup." | that skill still decides what happens to the branch; the directory is removed by parking it from another checkout, never by `git worktree remove`, which deletes git-ignored files. When a member's PR has merged and its agent file is done, the orchestrator parks that one folder at once with `run-end --member <id>` (decision `0502`). An agent never removes the checkout it stands in - it prints the one command instead |
| `## The run handoff — resume contract`, the sentence "the handoff cleanup and the safe cleanup are one combined end-of-run ask" | ask, then delete | adds: the same yes parks the run's own worktrees and, when no other run uses it, the record checkout |

The delegation list in the intro is untouched. `threadmill` has no alias mirror, so no
regeneration follows from these edits.

## 3. Planning skill (milestone `life2`) - the piece outside the brief's prefix

The 50 leftover checkouts are planning records, and no text tells a planning run what to do with
its checkout when the plan is merged.

| File | Section | Change |
|---|---|---|
| `skills/threadmill-parallel-planning/SKILL.md` | `### P7 — Handoff to /threadmill`, after "This skill stops here." | one paragraph: the checkout this run wrote through is its leftover. When the run that executes the plan uses the same checkout, that run's end-of-run step 6 parks it. A plan that is never executed leaves the checkout to the map, which offers it once it has been idle a month (decision `0101`). No new mechanism: `run-end --checkout` needs a winding-down fold to anchor its "no other writer" check, and a planning-only record has none |
| `skills/threadmill-parallel-planning/references/planning-safe.md` | `## Lifecycle` | one sentence: the planning tier survives on the branch; the checkout is a directory and is parked, per P7 |
| `skills/t-pp/SKILL.md` | whole file | regenerated mirror, never hand-edited |

## 4. Entry, registration and docs (milestone `life2`)

| File | Section | Change |
|---|---|---|
| `skills/threadmill-worktrees/SKILL.md` | new file | the skill entry (canonical name `threadmill-worktrees`) |
| `skills/_aliases/generate-aliases.mjs` | the `ALIASES` table | one entry, `t-w` |
| `skills/t-w/SKILL.md` | new file | generated mirror |
| `skills/threadmill/bin/selftest.mjs` | the `HARNESSES` table and the "WHAT IT RUNS" header comment | one entry and one comment line: name `worktree-map`, file `worktree-map.mjs`, args `["--selftest"]`, green `/^worktree-map-selftest: \d+\/\d+ PASS, 0 FAIL/m`, cannot-run `/^worktree-map-selftest: COULD NOT RUN/m` with `why: "the hermetic fixture could not be built"`, `env_exits: [2]` (inventory's answer to lifecycle T2/T4) |
| `skills/threadmill/bin/safe-selftest.mjs` | S90, half 2 | a written exemption for canonical skills born after the rebrand (today: `threadmill-worktrees`), each with its reason, in the style of S94's exemption map |
| `README.md` | the skills list; the self-test list in "Install"; "Handy one-liners" | one bullet, the harness name, one command |
| `docs/feature-catalog.md` | section 1 table; section 2 (one entry for the CLI, the drill table); section 3 table; changelog | one row each, one changelog line |
| `docs/farm-contract.md` | section 1, the class table | the new canonical and the new alias |

README and the catalog already omit `farm-guard` from their self-test lists, and the catalog says
"all four drills". Touch each list once: add the missing name with the new one and drop the count.

## 5. The fixture `life1`'s cases build, and the six wrong-target mutations

One hermetic repository: a base branch; a record checkout holding a finished run (`run.json` at
`winding-down`; two members `done`, each with its own worktree and branch, each committed to
minutes before the case runs; two escalation entries; a released lock tombstone; two backlog
tickets; `field-defaults.yml`); a foreign worktree that no agent file names; a second record
checkout in which another run is recorded. For the one-member form, the same record one step
earlier: `run.json` still `running`, one member `done` and one `working`. For the checkout rule, a
variant with one commit after the winding-down fold that edits `backlog/` (another writer).
A variant with an interrupted `park` (a `prepared` event, no `completed`) for one member.

The members' last heartbeats in their agent files are as recent as their commits, because that is
what a real end of run looks like. The fixture has no session transcripts. Under thread T5's
assumption (a finished member's heartbeat is not a sign of life; a session counts only while it is
live) the members park. If T5 is refused, the "every worktree is parked" case cannot pass, and that
goes to the owner as a decision, the way T1 would have.

A mutation counts only if a case goes red. Each lands in the lifecycle command's own code:

1. Take worktrees from git's own list instead of from the agent files -> the foreign worktree
   would be parked.
2. Drop the check that a worktree is still on the branch its agent file records -> a reused path
   would be parked as the member's.
3. Widen the deletion set by one path (a lock tombstone, `backlog/`, `field-defaults.yml`) ->
   something meant to survive is deleted.
4. Drop "no `run.json` in the record" from the step-6 rule -> another run's checkout is parked.
5. Drop the caller-inside check -> the command parks the directory it runs from.
6. Drop the status condition -> a live run's records are deleted (run-wide form), or a working
   member is parked (one-member form). Two cases.
7. Drop condition 6 of the step-6 rule -> a checkout another writer is using is parked.

Mutations 5 and 6 can also be stopped by actions' own checks (the caller-inside refusal; a fresh
heartbeat of a working member). Those cases therefore assert this command's reason code and that
`plan` was never called for the target; otherwise the mutation survives behind the second line of
defence and the case proves nothing. The same holds for any other refusal actions turns out to
duplicate.

Why mutations 1, 2, 4, 6 and 7 matter more now: the `run_end` marker is attached only by this
command and waives three activity signals in actions. These checks are what keep that waiver off
anything that is not this run's finished work.
