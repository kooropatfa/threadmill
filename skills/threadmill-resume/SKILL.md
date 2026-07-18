---
name: threadmill-resume
description: Use to revive a Traktor run after a machine restart, sleep, crash, or a usage-limit re-login — one command that reads the safe (`.safe/` on the default branch, falling back to legacy `.ledger/`/`.agents-hub/`) plus the local beat tier, classifies every agent LIVE/SUSPECT/DEAD, and resumes whatever fell — a successor Traktor takes over via the CAS takeover, dead Peasants are re-dispatched (Auto) or given paste-commands (Manual), and when invoked inside a Peasant worktree it resumes AS that Peasant. Triggers on "/threadmill-resume", "/traktor-resume", "/threadmill-r", "/t-resume", "/t-r", "resume the run", "resume from seif", "resume from ledger", "revive the agents", "the machine restarted", "I hit the usage limit", "continue the orchestra", or stale beats in a repo with .safe/ or .ledger/. Idempotent — when nothing is dead it just renders the status table.
---

# Threadmill resume

**Runtime preflight:** read the core Threadmill reference
`references/agent-runtime-adapters.md`, map vendor tool names and resolve the installed skill root
before any command. Resume semantics do not change across Claude Code, Codex or fallback runtimes.

One command that brings a fallen run back. It reads the **safe** — `.safe/` on the default
branch, falling back to a legacy `.ledger/` (or `.agents-hub/`) when a run predates the rename —
plus the local beat tier and `docs/handoffs/` — never the memory of a dead session — and
revives exactly what died. **Resume, never re-plan: a run with a handoff is never re-planned.**
This file is the runbook only; all protocol mechanics (merged Phase 0 boot ritual, clocks, epoch
CAS, locks, messaging) live in the `threadmill` skill - `references/ledger-protocol.md`. Tools are
invoked from the detected Threadmill skill root, never assumed to exist in the project repo.

## Locate the safe

1. `git fetch <remote> <base>` FIRST — read committed state only after the fetch.
2. **The safe dir on the default branch** (`.safe/`, else legacy `.ledger/` → `.agents-hub/`) →
   continue. Legacy-only keeps working via fallback — do NOT auto-migrate (the user keeps
   `.ledger/` as a backup). To manually migrate: `node ~/.claude/skills/threadmill/bin/ledger-write.mjs --migrate-legacy`.
3. None of `.safe/`/`.ledger/`/`.agents-hub/` → "no safe here — nothing to resume; to start a
   run, load the `traktor` skill." Stop.
4. **Branch-ownership guard (run before any classification or takeover).** A safe dir is
   coordination-only and belongs to ONE run branch; if it was committed on a shared branch it
   leaks into every branch forked from there, so a safe dir (`.safe/` or legacy `.ledger/`) being
   *present* does NOT mean it is *this* context's run. Read `run.json.base_branch` and compare to
   the current branch (`git rev-parse --abbrev-ref HEAD`). The handoff's **`## Filesystem context`**
   section (if present) also lists **sibling worktrees that MUST NOT be written** — cross-check it
   here; a checkout named there is an old `_ledger`/`_safe` worktree or a parallel-run clone that
   this resume must not touch.
   - **match** (or you are inside one of this run's Peasant worktrees — see "Detect who you are")
     → this run owns this checkout; continue.
   - **mismatch** → the safe was *inherited* via branch history, not authored here. Do NOT take
     over, do NOT write. Report: "Found `.safe/` (or `.ledger/`) for run `<run_id>` whose
     base_branch is `<base>`, but you are on `<current>` — this safe was inherited, it is not
     this context's run. To resume that run, switch to `<base>` (or its Peasant worktree) and
     re-run `/traktor-resume`. To stop the leak, gitignore `.safe/` on feature branches and commit
     it only on the run branch." Then stop (report-only). Override only on explicit user
     confirmation that they really mean to drive `<run_id>` from here.
5. `.ledger/run.json` missing (run predates it) → reconstruct it once from the newest handoff +
   the agent files; ask the user only `launch_mode`.

## Detect who you are (first match wins)

- `./.agent-session.md` with `agent-id: <id>` ≠ traktor → **you are that Peasant.** Run the
  **merged Phase 0** (`traktor` skill, `references/ledger-protocol.md`) — it already covers the
  duplicate guard, the in-lock epoch CAS claim, dirty-worktree salvage, lock re-validation, and
  inbox catch-up. Done here.
- cwd inside `../<project>-worktrees/<id>-<slug>` but no session file → infer `<id>` from the
  path, confirm against `agents/<id>.json`, ask the user one yes/no, then run the merged Phase 0.
- cwd is the main repo → **Traktor candidate**; continue below.

## Classify every agent (read-only — write nothing yet)

Run `node ~/.claude/skills/threadmill/bin/ledger-table.mjs --dead` after the fetch. Per agent:

- **Beat tail age** — `<local_beats_dir>/<id>.jsonl` (same machine, minute-grade).
- **Branch commit age** — `git log -1 <branch>`.
- **Git-tier state** — `agents/<id>.json` status + `resume.updated` + safety-fold freshness.
- **(Auto) task handle** — the dispatched agent's task status/output.

Verdicts LIVE / SUSPECT / DEAD per the thresholds in `field.yml multi_agent.timeouts`; agents
with `status: done` are excluded. The Traktor itself: same machine → `traktor.jsonl` tail age;
cross-machine → `run.json` `traktor.last_monitor_pass` older than `T_traktor_dead` → dead.
**Machine-sleep tell:** ALL beat tails stale at the same timestamp → everything died together,
worktrees and branches intact → full takeover, no per-agent debugging.

## Successor-Traktor takeover (Traktor dead, or no live Traktor)

1. **Read the newest `docs/handoffs/*.md` FIRST** — STATUS, locked decisions, next step.
   Also surface the **`## Review & backlog`** section (per-PR verdicts + deferred tickets) so you
   do not re-review work already assessed or silently drop deferred items.
2. Read `run.json` — launch mode, remote/base, wave state, worktrees root.
3. **CAS takeover, as your FIRST git-safe write** (takeover IS the act of becoming Traktor):
   `AGENT_ID=traktor node ~/.claude/skills/threadmill/bin/ledger-write.mjs --run --takeover
   --predecessor "<old session_label>"` — it dies if the committed `session_label` ≠ the
   predecessor, or if the committed `last_monitor_pass`/`takeover_at` is fresher than
   `T_traktor_dead` (deadness re-validated inside the write-lock); `--force` only with explicit
   user confirmation. Two concurrent resumers cannot both become Traktor.
4. Arm the beat watcher over `local_beats_dir` (time-based wakeups only where the harness allows
   them — fallback, not default), render the table (`ledger-table.mjs`) immediately, append your
   own orchestrator beat, clear any `THREADMILL-STALE` attention flags (also recognise the legacy
   `TRAKTOR-STALE` token from a pre-rebrand peasant) and log the cause.
5. Locks held by dead holders: **flag them in the table — never reclaim as a resume side-effect.**
   Reclaim runs in the monitor loop via `--suspect-lock` → grace → reclaim.
6. Revive dead Peasants (next section).

## Revive dead Peasants

**Diagnose first:** read the dead Peasant's beat tail (last step, `last_cmd`, exit code,
`attention`) and, in Auto, the old task's `TaskOutput`. Died mid-test vs hung on a prompt vs
machine sleep changes the brief's first action. The successor is built EXCLUSIVELY from committed
state — never blind-relaunch, never wipe or recreate an existing worktree.

**Ready-to-build gate applies to revival too.** When the gate is active for the dead Peasant
(field.yml `workflow.ready_gate` non-empty, or its agent file carries a stamped `approval` block),
re-check its `<SAFE>/approvals/<id>-<slug>.json` fetch-first BEFORE re-dispatching (Auto) or
printing its paste-block (Manual): record not `ready` (missing, tier-incomplete, or sha-stale —
e.g. the spec was edited while the Peasant was down) ⇒ do NOT relaunch; print the approval
one-liner with the fresh sha and escalate instead (`traktor` skill,
`references/launch-modes.md` → wave gate; `references/field-yml-schema.md` → Approvals record).
A revived Peasant re-checks the same gate itself at boot step 8 — this pre-check just avoids
launching a session that would immediately block.

Per dead Peasant, generate the brief from the Ledger only:

```
RESUME BRIEF — <id> (<slug>)        generated <utc> from the Ledger @ <short-sha>
You are Peasant <id>, epoch <n+1> to CAS-claim (committed epoch: <n>). Resume; do not re-plan.
- Worktree: ../<project>-worktrees/<id>-<slug>   Branch: <id>/<slug> @ <sha> "<subject>"
- Scope: <scope>   owns: <globs>   depends_on: <ids+status>   done_when: <sentence>
- At death (beat tail): status=<status>  task="<task>"  step="<step>"
  last_cmd="<cmd>"  exit=<code>  progress=<n>
- resume.next_step: "<text>"   (resume.updated <age> ago; git log -1 <age> ago — commits newer
  than resume.updated mean next_step is stale: re-derive from the commits. Git is truth.)
- PR: <resume.pr number/url/state | none>   milestone ETA: <resume.milestone_eta>
- Checklist (your checklist.md section):
  - [x] <done step>
  - [ ] <next step>
- Inbox: <open threads addressed to you | none>
- Locks: <none | locks_held: "<name>" fence=<n> — run --check-lock <name> --fence <n> before ANY
  DDL/release; locks_held is your fence source whenever .agent-session.md is absent>
- Assumptions: <resume.assumptions | none>
First action: run the merged Phase 0 boot ritual (traktor skill, references/ledger-protocol.md)
— it claims your epoch, salvages any dirty worktree, re-validates locks — then continue from
next_step.
```

- **Auto** (`run.json.launch_mode: auto`): `TaskStop` the dead agent's old task handle BEFORE
  re-dispatching — never two sessions under one id. Then re-dispatch the brief as a background
  agent in the existing worktree. Restart-once rule: a second death on the same milestone →
  escalate to the user, don't loop.
- **Manual**: print one paste-block per dead Peasant and stop — never launch terminals:

```
# m3 — dead 22m (beat tail: step "running tests", last_cmd "npm test", exit 1)
cd ../<project>-worktrees/m3-chat-api && claude
# then type: /traktor-resume     (it detects the worktree and resumes as m3)
```

Symmetric on purpose: the Peasant-side resume is this same command.

Edge cases:

- Worktree deleted → prepend `git worktree add ../<project>-worktrees/<id>-<slug> <branch>`.
- Branch never pushed → warn "work may exist only in the dead worktree — inspect before
  recreating anything."
- Dependency gate unmet → the revived agent comes up into the normal poll-the-gate wait. Correct.
- Dead Peasant whose milestone is `done` → nothing to revive; propose the checklist tick instead.

## Idempotency

- Nothing dead → render the table + "all <n> agents live — nothing to resume." Zero Ledger
  writes, zero dispatches.
- A live Traktor exists and you were invoked in the main repo → do NOT take over; report-only.
- Two resumers in parallel → the takeover is one CAS commit; the loser sees it land and
  downgrades to report-only.

## What this skill does NOT do

- Never re-plans — a run with a handoff is never re-planned.
- Never reclaims locks as a resume side-effect.
- Never edits another agent's files.
- Never launches anything in Manual mode.
- Duplicates no protocol mechanics — clocks, epoch CAS, locks, messaging, and the merged Phase 0
  all live in the `traktor` skill's `references/`.
