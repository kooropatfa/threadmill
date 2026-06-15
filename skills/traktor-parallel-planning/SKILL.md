---
name: traktor-parallel-planning
description: Use to turn a large, unstructured goal into a Ledger-ready plan (the milestone documents the traktor skill's bootstrap consumes) when the PLANNING ITSELF should run as parallel cooperating agents — one Plan/Explore planner per research AREA (auth, payments, data, UI…), each drafting its milestones inside its own slice of the repo. This is the traktor skill's "Regime 2 → Regime 3" path made parallel. Product decisions are recorded async to a durable queue (a recommended option + "to confirm") and never block a planner; the user reviews them in BATCH. Every decision, sketch and milestone is a committed file under .ledger/planning/ from the first moment — survives restart/sleep/crash/branch-switch. Triggers on "/traktor-parallel-planning", "parallel planning", "plan this in parallel", "zaplanuj równolegle", "rozpisz plan", "rozpisz to na milestone'y", "przygotuj plan dla traktora", "plan the milestones", "decompose this goal", "make this Ledger-ready", or a large goal handed to the traktor skill that classifies as Regime 2 (large + unstructured). Hands off to the traktor skill for execution.
---

# Traktor parallel planning

Turns a big, unstructured goal into a Ledger-ready roadmap — where the **planning** runs as
parallel cooperating agents, not just the build. This is the `traktor` skill's **Regime 2 → Regime
3** bridge (`traktor` skill, "Classifying the request"): it produces exactly the milestone
documents `bin/bootstrap-agents.mjs` consumes, then hands off to `traktor` for execution. **This
file is the runbook only;** every mechanic — `.ledger/` writes, git threads, escalations, the
Phase 0 boot ritual, the milestone contract + sanity gate — lives in the `traktor` skill's
`references/`. The one thing this skill owns and defines is the `.ledger/planning/` subtree →
`references/planning-ledger.md`. Tools are invoked from the skill install path
(`~/.claude/skills/traktor/bin/ledger-write.mjs`), never assumed to exist in the project repo.

**Two roles in a planning run** (mirrors Traktor/Peasant, but for planning, and nobody is a Ledger
member):
- **Planning orchestrator** (`AGENT_ID=planner`) — the session the user chats with. Runs the
  intake, decomposes the goal into research AREAS, dispatches the parallel planners, relays
  cross-area threads, runs the batch review, synthesizes the final milestone set, and hands off to
  `traktor`. Sole writer of `index.md` and the final `milestones/`.
- **Area planner** (`AGENT_ID=plan-<area>`) — an in-session agent (like a sub-peasant), one per
  area, that explores its slice of the repo and drafts its milestones. Owns its own
  `areas/<area>/` subtree. **Not** a Ledger member: no worktree, no execution boot ritual, no
  `agents/<id>.json`, no beats. Its durable output is files under `.ledger/planning/`.

## Hard boundary — read first

- This skill **plans; it does not execute.** It writes ONLY under `.ledger/planning/`. It never
  creates a worktree, never launches a Peasant, never writes `agents/<id>.json` or `run.json` —
  that is the `traktor` skill's job (Regime 3), invoked at handoff (P7).
- **Durability is mandatory.** Every decision, sketch and milestone is a file under
  `.ledger/planning/`, committed via `ledger-write.mjs --stage` the moment it exists — not `/tmp`,
  not chat memory, not a `waiting_for_human` status. The file is the source of truth; any UI
  (`AskUserQuestion`) is a convenience over it.
- **Planners never block on the user.** A product decision is recorded with a recommended option
  and the planner keeps going under that recommendation; the user resolves the queue in batch.
- **Planners are restricted to** `--stage` / `--send` / `--reply` / `--inbox`. Never `--beacon`,
  `--run`, `--claim`, `--block` (the last dies under a held lock anyway — `ledger-write.mjs`).
- **One writer per file.** Each planner owns its `areas/<area>/` subtree and its own decision
  files; the orchestrator owns `index.md` and the final `milestones/`. Cross-area needs go through
  a git thread, never by editing another planner's files.

## Phase overview

```
P0  Preflight + boot      → cite traktor Phase 0; identities; index.md exists? → RESUME, not re-plan
P1  Intake (inline)       → light Q&A for intent/constraints/non-goals; write index.md (committed)
P2  Decompose into AREAS  → 2-6 disjoint domains; charter + owns-hint each; write areas/<area>/brief.md
P3  Parallel planners     → one per area (Explore→Plan); drafts milestones + artifacts + decisions
P3b Agent↔agent threads   → interface questions via --send/--reply, never --block
P4  Async decisions       → decisions/*.md + artifacts/ + milestone drafts, each --stage'd at once
P5  Batch review          → AskUserQuestion + preview; click → patch status:confirmed back to file
P6  Synthesis             → final milestones/<id>-<slug>.md; 7-point sanity gate; bootstrap-parser lint
P7  Handoff to /traktor   → bootstrap-agents.mjs .ledger/planning/milestones, then load traktor (Regime 3)
```

Full per-phase runbook, the area-planner brief template, the resume logic, and the boundary
section follow below. The `.ledger/planning/` layout, the decision-file schema, single-writer
rules, and resume mechanics live in `references/planning-ledger.md`.
