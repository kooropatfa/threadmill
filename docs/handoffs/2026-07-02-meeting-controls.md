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
- Last updated: 2026-07-02T14:20Z by threadmill (session threadmill-meeting-controls-2026-07-02)
- Run: `meeting-controls` — 4 milestones, waves [m1,m2] → [m3,m4]. **Wave 1 DISPATCHED** (m1+m2
  working as background agents since ~14:15Z). Wave 2 waits on m1 (m3/m4 depend_on m1).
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
2. Wave 1 in flight → monitor beats + wait for the two background agents' final reports; verify
   their done_when greps + selftest counts YOURSELF in their worktrees (past runs' self-reports
   were wrong twice — verify, don't trust).
3. m1 done+verified → dispatch wave 2 (m3, m4): create worktrees
   `/Users/m/projects/threadmill-worktrees/m3-bootstrap-stamp` (branch `m3/bootstrap-stamp`) +
   `m4-protocol-enforcement` (`m4/protocol-enforcement`) off THIS branch's HEAD **after folding
   m1's branch in** (m3/m4 implement against m1's frozen contract text — integrate m1 into the run
   branch first, then fork wave 2 from it). m2 integrates whenever done (independent).
4. Briefs for m3/m4: same template as wave 1 (see agents/*.json + milestone docs; briefs MUST
   carry spec_path + planning index path — confer refinement #5). m3 additionally: run
   `node --check` on each edited bin + selftest before/after + a fixture-dir bootstrap test per
   its done_when; m4: docs-only.
5. All 4 integrated → finisher on the integrated diff (`/simplify` + `/code-review` per field.yml
   pr_gate) → handoff update → end-of-run ask (integration/PR decision is the user's).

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
