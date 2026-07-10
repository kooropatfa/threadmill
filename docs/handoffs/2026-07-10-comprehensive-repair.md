# Handoff — comprehensive-repair run (planning; P3 planners killed by usage limit)

## Filesystem context (READ FIRST — /clear or a fresh session may drop you in the wrong cwd)
- **Repo worktree (ABS):** `/Users/m/projects/threadmill-worktrees/comprehensive-repair` —
  `cd` here before ANY command. Branch `repair/comprehensive` (from gh/main @ e0289c7).
- **Main checkout:** `/Users/m/projects/threadmill` is on `main` (e0289c7) — the panel runs from
  there; do NOT plan/build there.
- **Do NOT write these siblings:** `../threadmill-worktrees/f1-*…f10-*` (old runs),
  `/Users/m/.superset/worktrees/threadmill/*` (other sessions), `.ledger.bak/` anywhere.
- **Session shell resets to a superset worktree after /clear** — always hard-`cd` to the repo
  worktree above (this handoff format IS spec §1.1 being dogfooded).

## STATUS
- Last updated: 2026-07-10 ~23:00 CEST by planner (usage limit hit; resets 03:50 Europe/Warsaw)
- Phase: pp P3 — **all 6 area planners died on the usage limit with NO deliverables returned.**
  Their briefs are durable and re-dispatchable verbatim. P0-P2 + P1.5 confer are DONE and committed.
- Branch: `repair/comprehensive`, commits: d731eb5 (anchor spec), 6fbfe56 (spec §11 Fix D),
  106223b (P1 intake), a600899 (confer consensus record + confer_id stamp), 19a218f (P2: 6 briefs).
- Blocked on: usage-limit reset only.
- **Next step:** re-dispatch the 6 planners (P3) from their committed briefs — one read-only Plan
  agent per area, prompt = the dispatch prompt pattern below; then P4 persist their FILE blocks,
  P5 batch review, P6 synthesis+finisher, P7 bootstrap, /t-scr, execution.

## Run configuration (decided, do not re-ask)
- Anchor (source_of_truth): `docs/superpowers/specs/2026-07-10-comprehensive-repair.md` (§1-§11).
- confer_id: `2026-07-10-2202-comprehensive-repair-approach` — CONSENSUS (6 turns, planner +
  codex gpt-5.5:high + agy "Gemini 3.1 Pro (High)"). Record: `.safe/confer/<confer_id>.md`.
  Key amendments: Fix B ownership classifier (bootstrap-only archival, resume report-only, panel
  filter); D split D0(§11 now)/D1(renames early)/D2(purge last); safe.push own knob, CAS-aware
  (fetch→re-transform JSON, rebase content, fail-soft network); scr-audit severity split +
  .safe/scr-audit.jsonl; backlog per-file timestamp IDs; approvals schema {status, approver,
  timestamp, cites}; §8.4 auto-nudge → backlog.
- Areas + briefs (committed 19a218f): `.safe/planning/areas/{scr-save,safe-bins,
  dispatch-contract,ledger-purge,safe-architecture,comms-fill}/brief.md`. Decision ranges:
  A=09xx B=10xx C=11xx D=12xx F=13xx G=14xx.
- User pre-locked: Fix A guard = ABORT+print cd; Fix B = both mechanisms; no heat gating
  (global CLAUDE.md cleaned + memory saved); /t-scr checkpoint after P7 before execution.
- PR branches fetched locally: `pr/21`, `pr/24`. PR #22 = implement (not merge). #23 merged=plan 1 DONE.

## CRITICAL workarounds / execution constraints
- **§11 Fix D live bug:** confer.mjs (and only it) silently NO-OPS when invoked via the
  `~/.claude/skills/...` symlink farm (entrypoint guard realpath mismatch; exit 0, no output).
  ALWAYS invoke bins via the run-worktree real path:
  `/Users/m/projects/threadmill-worktrees/comprehensive-repair/skills/threadmill/bin/<bin>.mjs`.
- Repo writes are sandbox-blocked → `dangerouslyDisableSandbox: true` on write/commit.
- Commits: PLAIN local `git commit --no-verify` + Claude trailers (branch has no remote push).
- agy CLI must run OUTSIDE the sandbox (binds a localhost port for its language server).
- codex gpt-5.5:high turns take 5-9 min — run in background with BEACON_CMD_TIMEOUT=540.
- Beats: `SAFE_BEATS_DIR=/tmp/claude/safe/threadmill` on EVERY safe-beat/confer call (panel reads
  that bucket). Panel: http://127.0.0.1:4317, started from the MAIN checkout (`kill $(lsof
  -ti:4317)` + `cd /Users/m/projects/threadmill && nohup node
  skills/threadmill/bin/threadmill-panel.mjs > /tmp/threadmill-panel.log 2>&1 &`).
- Planner-agent stall: F and G stalled once (watchdog 600s) and were revived via SendMessage —
  that restart-once is SPENT for them, but the usage-limit kill is a machine-wide event (all six
  at once): full re-dispatch is correct, not per-agent debugging.

## P3 re-dispatch prompt pattern (per area — fill <area>, <sections>, <prefix>, <NNxx>)
"You are area planner `plan-<area>` … repo worktree /Users/m/projects/threadmill-worktrees/
comprehensive-repair … READ IN ORDER: your brief .safe/planning/areas/<area>/brief.md; anchor
spec (§<sections>); confer record .safe/confer/2026-07-10-2202-comprehensive-repair-approach.md;
milestone contract skills/threadmill/SKILL.md 'For planners'; then the area's code/docs targets.
Draft milestones (prefix <prefix>) with cites:, decisions <NNxx> (status: to-confirm, recommended
option). RETURN as ===FILE: <path>=== blocks (milestones → .safe/planning/areas/<area>/milestones/,
decisions → .safe/planning/decisions/) + ===THREADS=== section. You are read-only; the
orchestrator persists."
(Exact richer prompts used the first time are recoverable from this session's transcript, but the
briefs alone are sufficient — they carry the LOCKED consensus constraints.)

## Task list mirror (harness tasks #1-#7)
1 ✅ Krok 0 (spec+CLAUDE.md+memory) · 2 ✅ P1 intake · 3 ✅ P1.5 confer CONSENSUS ·
4 ⏳ P2 done, P3 planners TO RE-DISPATCH, P4 persist · 5 ⬜ P5 batch review+approvals ·
6 ⬜ P6 synthesis+finisher(/simplify→/code-review)+P7 bootstrap · 7 ⬜ /t-scr → execution
(Peasants per Fix C pattern: orchestrator-made worktrees from repair/comprehensive, NEVER
Agent isolation:worktree; SAFE_BEATS_DIR; brief "commit atomically, do NOT push").

## Run distillate (append-only)
### What broke
- Fix D (§11) discovered live: symlink-farm invocation of confer.mjs silently no-ops post-e0289c7.
- All 6 P3 planners killed by the account usage limit (~23:00, reset 03:50) before returning drafts.
- F+G had earlier stalled once each (600s watchdog) and were successfully revived via SendMessage.
### How fixed / mitigated
- Fix D: real-path invocation workaround + spec §11 committed (6fbfe56) for a wave-0 milestone (rd0).
- Usage-limit: this handoff; briefs re-dispatchable; zero planning state lost (all committed).
### Insights
- The three-way confer (codex+agy) materially improved the plan: ownership classifier, D-split,
  CAS-aware safe.push — all three would have been design bugs otherwise. Worth the ~25 min.
- Confirmation rounds for consensus need ~1 extra turn per foreign model — judge requires ALL
  sides' latest turns resolved:true.
