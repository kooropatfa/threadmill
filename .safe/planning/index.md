---
id: confer-plan-panel
confer_id: 2026-08-07-0230-confer-plan-panel-delivery-review
---
# Planning — Confer↔Plan wiring + panel review-view + context-fill fix

STATUS: planning · areas decomposed · planners dispatching
GENERATED: 2026-07-01
PLANNING_ORCHESTRATOR: planner
BRANCH: planning/confer-plan-panel (off integration/safe-brain-and-skill-fixes)
RECORD: .safe/planning/ (plain local commits; prior run's planning archived to .safe/planning-safe-brain-DONE)
SPEC: docs/superpowers/specs/2026-07-01-confer-plan-panel-design.md
MODE: async-batch (planners proceed under recommended options; user reviews decisions in batch)
DASHBOARD: http://127.0.0.1:4317 (this run beats under /tmp/claude/safe/threadmill as id=planner)
CONFER: NONE this planning run (pp-solo — U3 confer-hook doesn't exist yet; that's what we're building)

## Goal

Turn the approved spec into Safe-ready milestones. Five units, each → one milestone area.

## Hard constraints (locked — from spec, do not re-litigate)

- Repo `/Users/m/projects/threadmill` IS the live-skills source (symlinks read it live). Sandbox
  blocks writes there → executors use dangerouslyDisableSandbox.
- Record via PLAIN local commit (git add .safe/planning && git commit --no-verify + trailers), NOT
  safe-write --stage (that needs remote+reset; branch is local-only).
- Confer transport UNCHANGED (option A — shared file + turn-token, codex spawn per turn). No new
  transport, no DB, no held-process.
- Globally-unique group IDs (slug + randomUUID hex) — collision-safe for future multi-machine.
- Selftest must stay green. Atomic commits.

## Non-goals

- No new confer transport / no DB / no held-process model.
- No cleanup of the 34 dead runs (separate hygiene task).
- No change to how peasants execute milestones (traktor skill unchanged).

## Research AREAS (= the 5 units; unit of parallelism)

| area          | charter                                                              | owns hint (primary explore prefix) |
|---------------|----------------------------------------------------------------------|-------------------------------------|
| id-minter     | U1 — mint globally-unique group IDs (slug + randomUUID hex)           | ~/.claude/skills/traktor/bin/confer.mjs (mint helper) |
| confer-plan   | U2 — bidirectional confer↔plan link + schema                          | skills/threadmill-parallel-planning/references/planning-ledger.md, confer.mjs --render-record |
| pp-hook       | U3 — pp opens confer (D1) + stamps confer_id on consensus (D4) + forces /simplify+/code-review (D6) | skills/threadmill-parallel-planning/SKILL.md |
| panel-confer  | U4 — panel confer/review tab: list all confers, live transcript, review-gate by consensus | skills/threadmill/bin/panel/confer.js, threadmill-panel.mjs (/api/confer/*) |
| context-fill  | U5 — safe-beat auto-reports context-fill every beat                  | skills/threadmill/bin/safe-beat.mjs |

Notes / cross-area seams (flag via git thread, don't silently claim):
- **U1 mint** is consumed by U2 (the id it binds) and U3 (the id it stamps) — id-minter publishes
  the mint signature; confer-plan + pp-hook depend on it.
- **U2 link** (plan.confer_id ↔ confer.plan) is read by U4 (the panel surfaces + gates on it).
- **U3 review-ready** (consensus flag) is what U4's badge reads.
- id-minter is the root (depends_on []); confer-plan + pp-hook depend on id-minter; panel-confer
  depends on confer-plan; context-fill is fully independent (depends_on []).

## Next step

Dispatch one Plan/Explore planner per area (P3). Each drafts milestones into
`areas/<area>/milestones/` + raises decisions as `decisions/*.md`. Batch-review (P5), synthesize
(P6), hand off to /threadmill (P7) for execution — where Peasants become visible on the dashboard.

> Reviewed via confer 2026-08-07-0230-confer-plan-panel-delivery-review — see .safe/confer/2026-08-07-0230-confer-plan-panel-delivery-review.md (status: consensus, post-delivery).
