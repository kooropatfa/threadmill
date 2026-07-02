# Handoff — meeting-controls run (wave 1 dispatched)

## Filesystem context (READ FIRST — /clear may drop you in the wrong cwd)
- **Run checkout (ABS):** `/Users/m/.superset/worktrees/threadmill/threadmill-repairs-and-solutions`
  — `cd` here before ANY command. Branch `threadmill-repairs-and-solutions` (LOCAL-only, no remote
  ref). The safe (`.safe/`) + planning live HERE, not in `/Users/m/projects/threadmill` (that main
  checkout sits on `main`).
- **Peasant worktrees (this run):** `/Users/m/projects/threadmill-worktrees/m1-docs-contract`
  (branch `m1/docs-contract`), `/Users/m/projects/threadmill-worktrees/m2-pp-anchoring`
  (branch `m2/pp-anchoring`). Wave 2 (m3, m4) NOT created yet.
- **Do NOT write these siblings:** old-run worktrees `f1-*…f10-*` under
  `/Users/m/projects/threadmill-worktrees/` (prior run safe-brain-and-skill-fixes), `_safe`
  worktree (detached), `.ledger.bak/` (user backup), the other superset worktrees.

## STATUS
- Last updated: 2026-07-02T14:45Z by threadmill (session threadmill-meeting-controls-2026-07-02)
- Run: `meeting-controls` — 4 milestones, waves [m1,m2] → [m3,m4]. **Wave 1 DONE + INTEGRATED**
  (m1 merge 50409b6, m2 merge 0681ac1 — both verified by the orchestrator: done_when greps +
  selftest 63/63 in their worktrees). **Wave 2 DISPATCHED** (m3+m4 working as background agents
  since ~14:45Z, forked from 3c5162a — post-m1-integration, so they implement the frozen
  contract).
- Plan: `.safe/planning/` (SAFE-READY) + **confer consensus**
  `.safe/confer/2026-07-02-1359-meeting-controls-plan.md` (gpt-5.5, 5 turns) — five binding
  refinements folded into m1/m3/m4 docs + agent files reseeded (commit 4a3730d).
- Safe: `.safe/` on THIS branch, PLAIN local commits (`git add <names>` + `commit --no-verify`),
  NOT safe-write --stage (branch is local-only). Old run archived:
  `.safe/planning-confer-plan-panel-DONE/` (incl. its run.json + agents f1–f5) — commit 05f60e8.
- Panel: http://127.0.0.1:4317 (pid on :4317; cwd = this checkout). Beats bucket:
  `/tmp/claude/safe/threadmill-repairs-and-solutions/` (panel derives it from the worktree
  basename — Peasants are dispatched with SAFE_BEATS_DIR pointing there).
- caffeinate: running (8h cap, started ~13:30Z).

## Next step (for a successor Threadmill)
1. `cd /Users/m/.superset/worktrees/threadmill/threadmill-repairs-and-solutions`
2. Wave 2 in flight (m3 bins + fixture tests, m4 protocol docs) → wait for the background agents'
   final reports; verify their done_when evidence YOURSELF in their worktrees (m3: node --check ×3
   + selftest + fixture A/B gate-on/gate-off transcripts; m4: greps + selftest) — past runs'
   self-reports were wrong twice; verify, don't trust.
3. Verified → merge `m3/bootstrap-stamp` and `m4/protocol-enforcement` into this branch
   (--no-ff, "integrate mN (…)" style), mark agents done in .safe/agents/*.json, commit.
4. All 4 integrated → finisher on the integrated run diff (`/simplify` + `/code-review` per
   field.yml pr_gate) over `git diff 4a3730d..HEAD -- skills/` → fix findings → handoff update →
   end-of-run ask (integration/PR/promote decision is the user's; branch is local-only).

## Execution constraints (verbatim lessons — keep honoring)
- Peasants: dispatch with `SAFE_BEATS_DIR=/tmp/claude/safe/threadmill-repairs-and-solutions`;
  orchestrator sets agents/*.json `status: working` at dispatch, `done` at verified finish
  (bootstrap seeds `idle` — panel counts idle+no-beat as dead).
- Sandbox blocks writes outside this checkout → `git worktree add` and Peasant Bash-writes into
  worktrees need `dangerouslyDisableSandbox: true` retry (Write/Edit tools work normally).
- Dev repo = live-skills source via `~/.claude/skills` symlinks → but symlinks point at
  `/Users/m/projects/threadmill` (on `main`), so this branch's edits do NOT go live until merged.
- NO push, NO PR by Peasants; integration + promote are user-gated (Phase 6).

## Review & backlog
- Confer verdicts: plan APPROVED with 5 refinements (all folded pre-dispatch — see the confer
  record's Decision section). Deferred there: `cites:` carry-through into agent files (backlog);
  comms/board delivery (PARKED until team board exists).
- Inherited from prior runs (untouched, still open): `.safe/backlog/` items incl. bk-f1
  (safe-write local-branch path) + bk-broadcast bundle.
