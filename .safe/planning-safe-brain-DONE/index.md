# Planning — Threadmill self-improvement: safe+Brain architecture + skill fixes

STATUS: planning · areas decomposed · planners dispatching
GENERATED: 2026-06-30
PLANNING_ORCHESTRATOR: planner
BRANCH: planning/safe-brain-and-skill-fixes (off gh/main 740da3a)
RECORD: .safe/planning/ (dedicated; .ledger/ kept as backup, untouched)
MODE: async-batch (planners proceed under a recommended option; user reviews decisions in batch)
DASHBOARD: http://127.0.0.1:4317 (this run beats under /tmp/claude/safe/threadmill as id=planner)

## Goal

Two pools of self-improvement work on Threadmill itself, planned in parallel into Safe-ready
milestones, then handed to /threadmill for execution.

- **Pool A — safe+Brain architecture** (the larger design): where the raw safe lives (dedicated
  local `safe` branch), optional Brain cross-machine comms, run-distillate → Brain, ask-once
  Brain bootstrap, and broadcast-save to live Peasants.
- **Pool B — small skill fixes** (known bugs + standing-obligation fixes): plan-mode save guard +
  full copy-paste resume block, receiving-code-review wiring, /simplify+/code-review finisher
  gate, alias frontmatter bug.

## Hard constraints (locked — do not re-litigate)

- Repo is `/Users/m/projects/threadmill` — the dev repo IS the live-skills source (symlinks in
  `~/.claude/skills` read it live; edits apply machine-wide immediately). Sandbox blocks writes
  there → executors use dangerouslyDisableSandbox for writes/commits.
- Record to `.safe/` on this dedicated branch; `.ledger/` stays as backup, NEVER deleted or
  mass-migrated. No `--migrate-ledger`.
- Raw safe = ALWAYS LOCAL, on its own `safe` branch, NOT master, NOT gitignored.
- Brain is a LOW-write curated store — architecturally unfit for the HIGH-write raw safe. So:
  raw-safe-local, distillate-only-to-Brain. Brain is NOT a hard dependency.
- Selftest must stay green (currently 61/61). Atomic commits.
- Reply language Polish; code/commits/UI English.

## Non-goals

- Removing the back-compat shims (ledger-*.mjs, traktor-panel.mjs, traktor* symlinks) — gated on a
  separate user "git OK" confirmation (D-LIST).
- Mass-migrating any `.ledger/` on disk anywhere.
- Executing the milestones — this run plans only; /threadmill executes (P7 handoff).

## Research AREAS (unit of parallelism)

| area              | charter                                                                   | owns hint (primary explore prefix)                          |
|-------------------|---------------------------------------------------------------------------|-------------------------------------------------------------|
| safe-branch       | Raw safe always local on a dedicated `safe` branch; dashboard reads it     | skills/threadmill/bin/{safe-write,safe-beat,bootstrap-agents}.mjs, threadmill-panel.mjs |
| brain-bridge      | Optional Brain cross-machine comms + run-distillate → Brain + new category | skills/threadmill-save/**, skills/threadmill/SKILL.md (Phase 1), references/handoffs.md |
| brain-bootstrap   | Ask-once solo-vs-Brain on bootstrap; explain Brain; .brains.yml; field.yml | skills/threadmill/SKILL.md (Phase 1 bootstrap), bin/bootstrap-agents.mjs |
| broadcast-save    | Orchestrator-going-down → broadcast /t-save to every live Peasant          | skills/threadmill/SKILL.md, threadmill-panel.mjs (save-baton/apiCompact) |
| skill-fixes       | Pool B: plan-mode guard, copy-paste resume, receiving-code-review, finisher gate, alias frontmatter | skills/threadmill-save/SKILL.md, skills/threadmill/SKILL.md, skills/_aliases/generate-aliases.mjs |

Notes:
- Pool A's A1→safe-branch, A2+A3→brain-bridge, A4→brain-bootstrap, A5→broadcast-save.
- Pool B (B1–B4) folds into the single `skill-fixes` area (small, mechanical, one owner). B5==A5
  (deduped into broadcast-save).
- Cross-area seams to watch: distillate format (brain-bridge) depends on what the safe-branch
  model emits (safe-branch); broadcast-save reuses the panel save-baton path that brain-bridge's
  scr-distillate also touches — surface via git threads, not silent claims.

## Next step

Dispatch one Plan/Explore planner per area (P3). Each drafts milestones into
`areas/<area>/milestones/` and raises product decisions as `decisions/*.md` (recommended option +
to-confirm). Batch-review decisions (P5), synthesize final `milestones/` (P6), hand off to
/threadmill (P7).
