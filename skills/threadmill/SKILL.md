---
name: threadmill
description: Use when one or more coding agents (Claude Code, Codex, …) work on the same repository — from a single isolated feature/ticket up to N parallel agents (a Threadmill orchestrator + Peasant workers) coordinating through the safe (the run record; formerly the Ledger), a git-backed coordination record. Triggers on phrases like "be the threadmill", "be the traktor", "/threadmill", "/traktor", "let's start a new feature", "work on ticket X", "begin work on Y", "start the seif", "start the ledger", "the seif", "the ledger", "clean the seif", "multi-agent run", "parallel milestones", "orchestrate the agents", "emit the plan contract", or when the repo contains `.safe/`, `.ledger/` (legacy — offer migration), `.agents-hub/` (legacy — offer migration), or `field.yml`. Also use when authoring a roadmap meant to be executed by this safe (see "For planners"). Project-agnostic; self-configuring on first run. (Both "seif" and "safe" invoke.)
---

# Threadmill

The **coordination layer** for coding agents on one repository: one isolated agent up to N parallel
agents (a **Threadmill** orchestrator + **Peasant** workers) coordinating through **the safe**, a git-backed
run record. Project-agnostic: it detects what it can, asks the rest once, caches it in `field.yml`. This
file is the router; full phase text: `references/phases.md`; why a rule exists: the repo's `docs/why/`.

## Runtime adapter + capabilities — read before Phase 0

- Resolve `THREADMILL_SKILL_ROOT` per `references/agent-runtime-adapters.md`. Every command path is
  `$THREADMILL_SKILL_ROOT/bin/…`: never a relative `bin/`, never a hard-coded `~/.claude/skills/…`.
- Every vendor-specific behaviour is tagged `[cap:<name>]` and gated by the capability matrix there:
  subagents, background, notify, message, task_control, file_watch, timed_wakeup, ask_user, push,
  slash_review, superpowers, worktree_isolation, hooks, instruction_file_install, context_clear,
  context_fill_signal, post_to_chat, tracker, model_select, effort_select. Absent capability → its
  degraded mode, never a silent skip.
- Choose the **contract tier** there: `full` (frontier model, `subagents` + `background`) or `lite`
  (single-member safe, Phases 0–6 without orchestration, no confer/panel/metrics — for small-context or
  weaker models, or when `subagents` is absent). Record the tier in the handoff.

## Two roles — know which one you are before doing anything

- **Threadmill** — the session the user chats with. Runs in the main repo, owns no worktree, writes no
  feature code: classifies, plans, splits work, launches and monitors workers, breaks deadlocks, recovers
  dead-held locks, relays escalations, keeps the run handoff current. The conductor, not an instrument.
- **Peasant** — a worker in its own isolated worktree doing one milestone or ticket. It may spawn
  in-session sub-peasants (not safe members) and talks to peers **only through the safe**.

**Single-agent work = a Peasant with a single-member safe** (agent file + run handoff, every run). A
multi-agent Peasant reads its id from `.agent-session.md` and runs the Phase 0 boot ritual every session.

## Hard rules — read first, never break

- `[SAFETY]` After setup, every git operation runs inside the dedicated worktree on the dedicated feature
  branch. Never `cd` back into the main repo for git work; never touch another branch.
- `[SAFETY]` Stage and commit only files this task changed, **by name** — never `git add -A` / `.`, never
  another agent's work, never an untracked file you didn't create.
- `[SAFETY]` No push to or merge into the base or a deploy branch (`main`/`master`/`staging`/`production`/
  release) without the user's go-ahead in this session — the Phase-6 promote gate.
- `[SAFETY]` No force-push, history rewrite, branch deletion or `git reset --hard` over un-pushed work
  unless the user asks for that exact operation in this session.
- `[SAFETY]` Safe writes go only through `node $THREADMILL_SKILL_ROOT/bin/safe-write.mjs` (write-lock;
  local commit first, optional mirror after). Never `cd` into `_safe` and push.
- `[SAFETY]` You are the sole writer of your own `agents/<id>.json` and of threads you opened (replying
  where addressed is the exception). Never edit another agent's file — open a thread.
- `[SAFETY]` The ONE write outside the repo and its worktrees is the consented self-install below.
- `[PROTOCOL]` Re-read `.agent-session.md` before any commit, push or merge decision.

## Self-install — Threadmill forces its own use

`[cap:instruction_file_install]` On Claude Code only, Threadmill keeps a marker block (`THREADMILL-META v1`)
in `CLAUDE.md`: ask once globally (Phase 0) and once per project (Phase 1), in the user's language. Install,
decline (recorded, never re-asked) and check go only through `node $THREADMILL_SKILL_ROOT/bin/claude-md.mjs`;
`/threadmill-uninstall` reverses it. Elsewhere: native skill discovery. Contract: `references/phases.md`.

## Autonomy contract — read before every decision

Invoking this skill pre-authorizes the following (full text: `references/phases.md` → Autonomy contract):

1. **The agent will** create worktrees/DBs, install deps, test, commit, push the feature branch, open PRs,
   watch CI, address reviews, fix what it detects — and promote only per Phase 6.
2. **No re-asking** on these when they serve the goal; "should I proceed?" on a routine step is a failure.
3. **Atomic commits as save points — by default after every file** (`workflow.commit_granularity`).
4. **Legible status:** `resume.next_step` always true; commands via `AGENT_ID=<id> node
   $THREADMILL_SKILL_ROOT/bin/safe-run.mjs "<step>" -- <cmd>`; explicit `safe-beat.mjs` at step
   boundaries feeds the cross-session view — but who watches liveness is native-first
   (`references/peasant-comms.md` → "Which machinery watches a Peasant").
5. **Keep working while CI runs**, in scope only; poll checks, comments, `reviewDecision` `[cap:timed_wakeup]`.
6. **Self-remediation is the default** — see below.
7. **Durable-capture reflex:** every bug, audit, artifact or decision is committed in the step that
   produces it, plus a handoff entry. The transcript and `/tmp` are not records.

**Default to acting** inside your worktree when the step is reversible and consistent with `field.yml`.
**Stop and ask ONLY when:** (1) a destructive act is not pre-authorized; (2) a base/deploy push or merge
lacks Phase-6 approval; (3) a change leaves your worktree or `owns` (consented self-install excepted);
(4) you'd commit something you don't recognize; (5) a shared migration/resource op isn't isolated
(multi-agent: take the migration lock instead); (6) you're genuinely unsure and the wrong reading is hard
to undo; (7) a fix needs a product decision. **Then send the strongest signal** — `[cap:push]` /
`[cap:post_to_chat]`, with the safe (`status: waiting_for_human` + `human-escalations/`) as the floor.

## Work in public

- **Entry (Phase 1):** resolve the work item — look first (prompt, branch, origin, PR, handoff), ask at
  most once: link · open one for me · no ticket (recorded as `work_item: none (<reason>)`).
- **Report at the origin** (e.g. the Slack thread), threaded, on material transitions only: started, PR
  open (Phase 5), blocked, done (Phase 6). **Ping** waiting stakeholders when work is ready for review,
  use or takeover. **Sign** every outward message on the operator's behalf `— <first name>'s Claude`.
- No capability → the signed message goes to the handoff's `## Outbox`. Contract: `references/work-in-public.md`.

## Model plan — which model and effort for which role

Once per run, before the first work starts (with the work item, never mid-run, never on resume), ask
the operator `[cap:ask_user]` for the **model plan**: model + effort for the Threadmill/planners, the
Peasants (a milestone's `model:`/`effort:` frontmatter overrides) and the finisher, plus the finisher
order (simplify → review recommended). Presets: Balanced (recommended) · Max everywhere · Fast ·
Custom. Stored in `run.json.models` (and `field.yml models:` if the operator says remember); dispatches
pass it `[cap:model_select]`/`[cap:effort_select]`. Contract: `references/models-and-effort.md`.

## Phase overview

| Phase | Duty | Detail in `references/phases.md` |
|---|---|---|
| 0 | Keep the machine awake — `[NICE]`, best effort | Phase 0 |
| 0.5 | Set the terminal tab title | Phase 0.5 |
| 1 | Work item + model plan; load `field.yml`, ask only what's missing; project self-install; Brain ask | Phase 1 |
| 2 | Isolated worktree (multi-agent: the orchestrator creates it, never `isolation: "worktree"`) | Phase 2 |
| 2.5 | Bootstrap to a green smoke-test | Phase 2.5 |
| 3 | Notifications, `.agent-session.md`, open the run handoff | Phase 3 |
| 4 | Work loop: own files only, commands via safe-run, confer hooks | Phase 4 |
| 5 | Finisher, push, PR, post + ping; done = all checks + all comments + approved | Phase 5 |
| 6 | Promote only on explicit approval; post done + ping | Phase 6 |

**Ready-to-build gate** (opt-in, multi-agent): with `workflow.ready_gate` set, a milestone also needs its
approvals before Phase 4, enforced fail-closed at wave launch (`references/launch-modes.md` → wave gate).

## Classifying the request (Threadmill, multi-agent)

1. **Small, one cohesive chunk** → do it yourself, inline, no Peasants — but still a single-member safe.
2. **Large, unstructured** → STOP: it needs a planning session first (see "For planners").
3. **Large, with milestone structure** (`id`/`owns`/`depends_on`/`done_when`/`out_of_scope`) → verify
   disjointness and the DAG, create the safe, launch Peasants by wave (`references/launch-modes.md`).

Prefer a single agent for sequential or same-file work: a multi-agent run costs about 15× the tokens.
Every brief: commit on your own branch at `commit_granularity`, never "I'll collect it" (`launch-modes.md`
→ "The peasant MUST commit"); if it may serve or measure a build, its own port (`launch-modes.md` →
"A local port is a SHARED resource").

## The safe, briefly

Two tiers. The **beat tier** is local and off-git (`local_beats_dir`): per-step beats, inbox fast lanes,
minute-grade telemetry that dies with the machine. The **git tier** is `.safe/` on the run's
coordination branch — agent files (with `epoch` and `resume`), `run.json`, threads, locks, backlog,
escalations — written **only via safe-write**, at material transitions plus the ≥10-min safety fold.
The coordination branch resolves `SAFE_BRANCH` → `field.yml safe.branch` → `safe`, is written through a
`_safe` worktree under the write-lock, and is where peers are read. Its base resolves `SAFE_BASE` →
`run.json.base_branch` → refuse. The `safe.push` mirror is off by default. See `references/safe-protocol.md`
→ *Where the safe lives*.

## The run handoff — resume contract

One live handoff at `docs/handoffs/<YYYY-MM-DD>-<slug>.md` in the working repo, STATUS first, so a
successor continues cold. Single-agent: committed normally on the feature branch. Multi-agent: the
Threadmill writes it via safe-write. A Threadmill joining a run in flight reads the newest handoff, then
`run.json`, then makes the CAS takeover its first safe write — and never re-plans. Mechanics:
`references/handoffs.md`; revival: `threadmill-resume`; read-only status: `threadmill-report`.

## Monitoring — native first

- With `[cap:background]` + `[cap:notify]` + `[cap:message]` + `[cap:task_control]`, in-session Peasants
  are watched through the harness's completion/failure notifications, steered with its messaging and
  stopped with its task control.
- Beats, the beacon and the R-tree stay for Manual mode and the cross-session view (`/threadmill-report`).
- Death is never declared on one clock: a stale beat beside a fresh commit is never dead
  (`references/peasant-comms.md`; long form: `references/phases.md` → Three status clocks).

## Going down — broadcast-save the fleet

Before clearing its own context the Threadmill fans a save to every live Peasant (`safe-write.mjs
--broadcast-save`), waits one beat window for acks, logs unacked ones to `human-escalations/` and clears
anyway; `/threadmill-resume` re-issues their save (`references/safe-protocol.md` → Broadcast-save).

## Deadlock & dead-held-lock recovery

Only the Threadmill reasons across agents and acts irreversibly. A wait-for cycle in `blocked_on` is
auto-broken (victim = newest block, always logged). A lock holder is dead only on **death evidence
(liveness + commit + beacon)** plus a grace deadline; takeover bumps the fencing token, and a revived
holder re-checks the fence before any DDL. Mechanics: `references/safe-protocol.md`.

## Self-remediation — fix what you detect

By default an agent fixes every bug or error it detects, in any role. In order: **in scope** → fix now
(atomic commit); **blocks `done_when`** → fix as part of the shared task, noted in the PR; **otherwise** →
a safe-ready ticket in `.safe/backlog/`. A tooling bug → a PR against the tool's own repo with a
regression test (the agent opens it, a human lands it); never hand-edit the INSTALLED skill copy.
Product decisions and other agents' `owns` → escalate. Loop: `references/remediation.md`.

## What this skill explicitly does NOT do

- It launches no terminals (launchers and Agent Teams do); the optional panel is a viewer, not the
  coordination layer. Peasants never launch agents — only the Threadmill (Auto) or the human (Manual).
- It never edits another agent's `agents/*.json`, never bypasses safe-write, never polls the user.
- Pre-push finisher (required): `[cap:slash_review]` → `/simplify` and standard `/code-review` in the
  model plan's order and finisher model, fixing every Critical/Important finding; without it, the adapter matrix's self-review fallback. The billed
  `/code-review ultra` is never auto-run. Pre-commit hooks are never skipped (`--no-verify`).
- It reimplements no worktree, plan, debugging, branch-finishing or skill-editing flow: it delegates to
  `superpowers:*` `[cap:superpowers]`, with inline fallbacks (`references/phases.md` → Delegation).
- It writes nothing to the home dir except the consented `CLAUDE.md` self-install.

# For planners — writing roadmaps that work with this safe

The planner contract — milestone fields, must-NOT rules, the `UNVERIFIED:` clause, the sanity gate and
plan-contract emission — lives in `references/planning-contract.md`.
