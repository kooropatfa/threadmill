# End of run - exactly which sections change, and to what

Sketch for decisions `0501` and `0502` and for both lifecycle milestones. Written under the
recommended options. The section boundaries are the commitment; the wording is a proposal for the
executing agent. Command spellings are working names (`run-end`, its phases) until the actions
and inventory areas fix theirs.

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
| Step 2 | "Branch/worktree teardown per agent via `superpowers:finishing-a-development-branch`" | record, then park, every worktree this run's agent files name (the command's first phase). Branches stay. A refused worktree stays and is listed with its reason. The checkout the caller stands in is never parked |
| Step 3 | one commit deleting `agents/*`, `threads/*`, `approvals/*`, `checklist.md`, resolved escalations, `run.json` | the same set, the same single commit, made by the command's second phase through `safe-write.mjs`. The caller names the resolved escalations; an unnamed one stays. Refused while a worktree named by an agent file is still unrecorded |
| Step 4 | handoff ritual, own commit | unchanged |
| Step 5 | `rm -rf` the run's `local_beats_dir` | unchanged |
| Step 6 | does not exist | park the record checkout (third phase), from another checkout. Lists when it refuses, says a refusal is a correct outcome, and that the command prints the `unpark` line |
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
6. Every commit on the checkout since step 1's commit was made by this cleanup. A commit by anyone
   else means somebody is writing here.

After the park: the rescue `head` ref resolves to the HEAD read before the call, and the commit
that last carried `run.json` is its ancestor. That is "the pinned record keeps the pre-cleanup
audit history".

Stated limit: a planning run that sits idle in the same checkout leaves no trace these six can
see. Nothing of it is lost - its record is on the branch and under the pin - and `unpark` brings
the directory back. The command prints that line every time.

## 2. `skills/threadmill/SKILL.md` (milestone `life2`)

Five sentences, in five places. No other line.

| Where | Today | After |
|---|---|---|
| `## Hard rules`, last bullet | the CLAUDE.md self-install is "the ONE write outside the repo and its worktrees"; "no other state in `~/home`" | a second, named carve-out: the worktree map's machine file, its page and its archive, each written only after the owner agreed on a first run; locations in `references/worktree-map.md`. Wording follows decisions `0301` and `0302`; if both land inside the repo, this row and the next are dropped |
| `## What this skill explicitly does NOT do`, last bullet | "the only home write is the consented, idempotent CLAUDE.md self-install" | the same carve-out, one clause |
| `### Phase 2`, the paragraph "Multi-agent run — the orchestrator creates the Peasant's worktree", its last sentence (the bookkeeping list) | stamps the agent file and passes `SAFE_BEATS_DIR` | the list gains "and records the worktree's birth", pointing at `references/launch-modes.md` -> Dispatch bookkeeping. No verb is named (asked for by the provenance area) |
| `### Phase 6`, last sentence | "When the user is done with the branch, use `superpowers:finishing-a-development-branch` for cleanup." | that skill still decides what happens to the branch; the directory is removed by parking it from another checkout, never by `git worktree remove`, which deletes git-ignored files. An agent never removes the checkout it stands in - it prints the one command instead |
| `## The run handoff — resume contract`, the sentence "the handoff cleanup and the safe cleanup are one combined end-of-run ask" | ask, then delete | adds: the same yes parks the run's own worktrees and, when no other run uses it, the record checkout |

The delegation list in the intro is untouched. `threadmill` has no alias mirror, so no
regeneration follows from these edits.

## 3. Planning skill (milestone `life2`) - the piece outside the brief's prefix

The 50 leftover checkouts are planning records, and no text tells a planning run what to do with
its checkout when the plan is merged.

| File | Section | Change |
|---|---|---|
| `skills/threadmill-parallel-planning/SKILL.md` | `### P7 — Handoff to /threadmill`, after "This skill stops here." | one paragraph: the checkout this run wrote through is its leftover; it stays while the plan may still be executed from it; once the plan branch is merged to base and no run was opened in this record, park it with the end-of-run command's last phase, from another checkout |
| `skills/threadmill-parallel-planning/references/planning-safe.md` | `## Lifecycle` | one sentence: the planning tier survives on the branch; the checkout is a directory and is parked, per P7 |
| `skills/t-pp/SKILL.md` | whole file | regenerated mirror, never hand-edited |

## 4. Entry, registration and docs (milestone `life2`)

| File | Section | Change |
|---|---|---|
| `skills/threadmill-worktrees/SKILL.md` | new file | the skill entry (canonical name `threadmill-worktrees`) |
| `skills/_aliases/generate-aliases.mjs` | the `ALIASES` table | one entry, `t-w` |
| `skills/t-w/SKILL.md` | new file | generated mirror |
| `skills/threadmill/bin/selftest.mjs` | the `HARNESSES` table and the "WHAT IT RUNS" header comment | one entry and one comment line: `worktree-map.mjs --selftest`, with the green and cannot-run patterns inventory fixed (inventory thread T4.1) |
| `skills/threadmill/bin/safe-selftest.mjs` | S90, half 2 | a written exemption for canonical skills born after the rebrand (today: `threadmill-worktrees`), each with its reason, in the style of S94's exemption map |
| `README.md` | the skills list; the self-test list in "Install"; "Handy one-liners" | one bullet, the harness name, one command |
| `docs/feature-catalog.md` | section 1 table; section 2 (one entry for the CLI, the drill table); section 3 table; changelog | one row each, one changelog line |
| `docs/farm-contract.md` | section 1, the class table | the new canonical and the new alias |

README and the catalog already omit `farm-guard` from their self-test lists, and the catalog says
"all four drills". Touch each list once: add the missing name with the new one and drop the count.

## 5. The fixture `life1`'s cases build, and the six wrong-target mutations

One hermetic repository: a base branch; a record checkout holding a finished run (`run.json` at
`winding-down`; two members `done`, each with its own worktree and branch; two escalation entries;
a released lock tombstone; two backlog tickets; `field-defaults.yml`); a foreign worktree that no
agent file names; a second record checkout in which another run is recorded.

A mutation counts only if a case goes red. Each lands in the lifecycle command's own code:

1. Take worktrees from git's own list instead of from the agent files -> the foreign worktree
   would be parked.
2. Drop the check that a worktree is still on the branch its agent file records -> a reused path
   would be parked as the member's.
3. Widen the deletion set by one path (a lock tombstone, `backlog/`, `field-defaults.yml`) ->
   something meant to survive is deleted.
4. Drop "no `run.json` in the record" from the step-6 rule -> another run's checkout is parked.
5. Drop the caller-inside check -> the command parks the directory it runs from.
6. Drop the winding-down and terminal-status condition -> a live run's records are deleted.

Mutation 5 is also stopped by `park`'s own check (it refuses the directory its caller stands in).
That case therefore asserts this command's reason code and that `park` was never called for the
target; otherwise the mutation survives behind the second line of defence and the case proves
nothing. The same holds for any other refusal `park` turns out to duplicate.
