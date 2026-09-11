# Design — Confer↔Plan wiring, panel review-view, and context-fill fix

Date: 2026-07-01
Status: approved-in-brainstorm, pending spec review
Reply language: Polish (this doc English — it's a spec). Code/commits/UI: English.

## Problem

Four pain points surfaced while running the Threadmill on itself:

1. **`/threadmill-pp` never confers.** Plans are produced by parallel-planning, but `grep confer`
   in `threadmill-parallel-planning/SKILL.md` = **0**. So even with a second model available, plans
   are NOT discussed cross-model — the user "przejebał ~3 runy bez konferencji". This is the core gap.
2. **No confer↔plan link.** A confer record lives in `.safe/confer/<id>.md`; a plan lives in
   `.safe/planning/`. Nothing binds them, so the user can't open a plan and see how the models
   discussed it. IDs today are human slugs (`safe-brain-and-skill-fixes`, `lotcode-struktura`) —
   collision-prone once a multi-person/multi-machine Threadmill exists.
3. **Panel confer/review view incomplete.** The user wants: a list of ALL confers (in-progress
   ones with no plan yet + finished ones with a plan), a LIVE view of the models talking, and a
   plan that only lights up as "ready to review" once the confer reaches CONSENSUS.
4. **Context-fill chart is empty.** `safe-beat --report-fill` exists but is opt-in; peasants never
   pass the flag, so `/api/agent/beats` returns `series:[]` and the per-agent context-fill chart
   ("zajebanie kontekstu") never fills.

**Root cause of the "everything is broken" feeling:** the panel on the user's screen (PID 60568,
started Jun 30 17:09) was a FOSSIL — a file-copy, not a symlink, running pre-fix frontend. A live
restart proved chat→peasant, confer, and the save-baton ALL work at the backend. Only context-fill
(#4) is a real code gap; #1–#3 are new wiring + surfacing on top of working machinery.

## Non-goals

- **No new confer transport.** Transport stays as-is (**option A**): the shared file `<id>.md` +
  `.jsonl` turn-token, foreign CLI (codex) spawned fresh per turn, `--wait` polls every 3s. Safest,
  crash-safe, git-backed, already built. The DB ("cyk cyk cyk") and held-process models are
  explicitly deferred — and neither speeds up the TURN (model think-time 3-30s is the floor;
  transport only speeds delivery + panel read).
- No change to how peasants execute milestones (that's the threadmill skill, unchanged).
- No mass cleanup of the 34 dead runs in this spec (separate hygiene task).

## Decisions (locked in brainstorm)

- **D1 Confer FIRST → plan grows from it.** When a second model is bound, planning STARTS from a
  confer over the approach; the plan document grows out of the discussion; CONSENSUS finalizes it.
- **D2 Bidirectional link.** Plan `index.md` gets `confer_id: <gid>`; the confer record gets
  `plan: <path-or-slug>`. Panel reads both and joins.
- **D3 Globally-unique group ID.** IDs = readable slug + short unique suffix (e.g.
  `safe-brain-a3f9c1`), suffix from `crypto.randomUUID()` (already imported in confer.mjs — no new
  dep). Collision-safe across machines/people (future multi-person Threadmill).
- **D4 Review-gate by consensus.** A plan lights up "ready to review" ONLY when its confer's
  `.jsonl`/status reads `CONSENSUS`. In-progress confers show live but the plan is not review-ready.
- **D5 Auto context-fill.** `safe-beat.mjs` reports context-fill on EVERY beat (drop the opt-in
  `--report-fill` gate; keep it non-fatal + off-model). The chart fills itself, no brief change.
- **D6 pp enforces finishers.** `/threadmill-parallel-planning` must require `/simplify` +
  `/code-review` at the right point in its process (same standing obligation f5 added to
  `/threadmill` Phase 5 — pp is the sibling gap).

## Units (each independent, well-bounded)

### U1 — Group-ID minter (confer.mjs / a tiny shared helper)
- **Does:** mint a `<slug>-<6hex>` group id from a subject + `randomUUID`.
- **Interface:** `mintGroupId(subject) → "slug-a3f9c1"`. Pure, deterministic-shape, collision-safe.
- **Depends on:** `crypto` (already imported).

### U2 — Confer↔plan binding (planning-ledger schema + confer record)
- **Does:** add `confer_id:` to the planning `index.md` frontmatter schema and `plan:` to the
  confer record frontmatter; document the read-both join.
- **Interface:** files carry the link; a reader resolves plan→confer and confer→plan by id.
- **Depends on:** U1 (the id), `references/planning-ledger.md`, `confer.mjs --render-record`.

### U3 — pp confer hook (threadmill-parallel-planning/SKILL.md)
- **Does:** when a second model is bound, pp opens a confer over the approach BEFORE/AS it drafts
  (D1); on CONSENSUS it stamps `confer_id` into the plan (U2) and marks it review-ready (D4).
  Adds the `/simplify` + `/code-review` finisher obligation (D6).
- **Interface:** runbook prose (a skill), not code. Cites the confer contract, doesn't reimplement.
- **Depends on:** U1, U2, the existing `threadmill-confer` skill + `confer.mjs`.

### U4 — Panel confer/review tab (panel/confer.js + /api/confer/*)
- **Does:** list ALL confers (in-progress no-plan + finished with-plan); live transcript view;
  plan rows show a "ready to review" badge only when the bound confer is CONSENSUS. `/api/confer/list`
  already exists and returns live confers with `attention:"CONSENSUS"` — extend it with the plan link.
- **Interface:** GET `/api/confer/list` (+ `plan` field), GET `/api/confer/transcript?id=`, SSE
  `confer` events (already wired in app.js SSE_TYPES). Frontend renders the list + live + gate.
- **Depends on:** U2 (the link the list surfaces), the existing SSE confer stream.

### U5 — Context-fill auto-report (safe-beat.mjs)
- **Does:** fire `panel-metrics.mjs --report` on every beat (not only under `--report-fill`),
  non-fatal + off-model.
- **Interface:** unchanged beat CLI; the side-effect always runs. `/api/agent/beats` series grows.
- **Depends on:** `panel-metrics.mjs --report` (exists).

## Data flow

```
pp (2nd model bound) ──U3──> confer.open(gid) ──(transport A: file + turn-token)──> CONSENSUS
        │                          │                                                    │
        │                          └── .safe/confer/<gid>.md  (plan: <slug>)            │
        └── .safe/planning/index.md (confer_id: <gid>) <───U2 bind───────────────────┘
                    │                                                     │
                    └──> panel U4: plan row + "ready to review" (gated on U4 reading CONSENSUS)
                    └──> panel U4: confer list (this gid, live transcript via SSE)

every beat ──U5──> panel-metrics --report ──> /api/agent/beats series ──> context-fill chart
```

## Error handling
- No second model bound → pp proceeds SOLO (no confer), plan is review-ready immediately (D1 only
  applies when a model is bound). Never block planning on an absent model.
- Confer never reaches consensus (LOOPING/ESCALATE) → plan stays NOT review-ready; panel shows the
  confer state; the user can force-review or re-run (escalation path already in confer.mjs).
- context-fill report fails → swallowed (non-fatal, as today); the beat itself never fails on it.
- Missing/renamed confer id in a plan → panel shows the plan without a confer link (graceful), not a crash.

## Testing
- U1: mint 1000 ids → all unique, all match `^[a-z0-9-]+-[0-9a-f]{6}$`.
- U2: a plan with `confer_id` + a confer with matching `plan` → a join resolves both directions.
- U4: `/api/confer/list` returns in-progress AND consensus confers; a plan bound to a non-consensus
  confer is NOT flagged review-ready; a consensus one IS.
- U5: after N beats, `/api/agent/beats?id=X` series has N points (was `[]`).
- Selftest stays green (add a U2 join scenario + a U5 series-grows scenario).
- End-to-end: run a tiny pp with a 2nd model → confer opens, transcript streams live in panel, on
  consensus the plan lights up review-ready with a working transcript link.

## Execution note (D6, applies to THIS run too)
This spec → writing-plans → a Threadmill run. That run itself runs `/simplify` + `/code-review`
before finishing (the finisher gate). And U3 bakes the same obligation into pp permanently.
