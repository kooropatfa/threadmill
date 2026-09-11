# Handoff — comprehensive-repair: successor takeover + rebrand amendment (the rename to Threadmill)

## STATUS (read this first — updated 2026-08-07 ~00:00 UTC, limit-imminent checkpoint)

Successor Threadmill `comprehensive-repair-orchestrator-successor-2026-08-06T2249` (takeover
`f890249`). Run `comprehensive-repair`, branch `repair/comprehensive`, remote `gh`, mode auto.
EVERYTHING below is committed AND pushed — a fresh session resumes losslessly via
`cd ~/projects/threadmill-worktrees/comprehensive-repair && /threadmill-resume`.

**DONE this epoch (chronological):**
1. Takeover `f890249`; inherited `.ledger/` archived → `.ledger.bak/` (`8fb2224`, decision 1203);
   `_safe` write-worktree un-stuck (was detached on v9 `b066993` — reset to run branch).
2. W0 engineer approvals ×10 recorded (`e6f250a`, relay of explicit user approval, decision 0501).
3. **W0 dispatched AND fully collected: 10/10 done** — ra0, ra3, rb1, rc1, rd0, rd1, rf1, rf2,
   rg1, rg3 all merged into `repair/comprehensive` (`collect(<id>):` merge commits), selftest
   64/64 green after EVERY merge except the LAST — see FIRST ACTION below. Checklist ticked for
   9 (rg1's tick pending — do it with the S59 fix). Peasant branches kept (never pushed).
4. **SCOPE AMENDMENT executed**: area R (eradicating the pre-rebrand name) planned end-to-end:
   - Decisions 1501/1502/1503 confirmed (same-run; machine-wide migration no-coordination;
     shims-first-removal-last with /t-resume green at every commit).
   - **Confer CONSENSUS** (6 turns, codex gpt-5.5:high + agy Gemini 3.1 Pro High):
     `.safe/confer/2026-08-06-2324-area-r-rebrand-approach.md`. Key rulings: R0 dual-key
     run.json (`threadmill:` canonical + `traktor:` alias until R5); R5 removes MECHANICAL shims
     only — the legacy trigger phrases stay recognized forever (invisible, never advertised);
     R waves strictly AFTER rd2b.
   - Damage inventory: `.safe/planning/areas/rebrand/artifacts/damage-inventory.md`
     (748 old-name / 1174 `ledger` live mentions; structural+prose+behavioral; field.yml hardcodes
     remote `kooropatfa/traktor`!; claude-md TRAKTOR-META; selftest fixtures; panel routes).
   - **Final milestones committed**: `.safe/planning/milestones/rr{0..5}-*.md` — sequential
     chain rr0→rr5 (read-both substrate → identity renames → skill-text sweep → farm/install/
     config → machine sweep → shim removal). Waves w6..w11, all after rd2b.

**S59: FIXED** by orchestrator hotfix `97893aa` (--print-runs exits in the stdout flush
callback; 64KiB pipe truncation). Selftest 64/64 + panel-selftest 25/25 green at handoff time.

**APPROVALS: ALL 31/31 RECORDED** (`.safe/approvals/` — W0 collected; W1-W5 + rr0-rr5 batch-approved
by the user pre-relogin, relayed per 0501). Every remaining wave is dispatch-ready with NO further
human gate (sha-bound; if any spec is edited, the gate flips stale automatically).

**FIRST ACTION for the continuator: dispatch W1** — ra1, rb2, rc2, rf3, rg2, rg4 (all approvals
ready). Use the EXACT W0 pattern (this epoch's proven flow):
1. `git worktree add -b <id>/<slug> <root>/<id>-<slug> repair/comprehensive` per member.
2. Dispatch bookkeeping: agents/<id>.json status=dispatched + worktree path (one staged write).
3. Launch each Peasant as a background agent with the W0 brief shape: cd worktree; read
   .safe/planning/milestones/<id>-<slug>.md + .safe/agents/<id>.json; epoch claim
   `AGENT_ID=<id> safe-write --claim <id> --epoch 0`; .agent-session.md UNTRACKED; beats to
   /tmp/claude/safe/threadmill/<id>.jsonl; approval sha gate; owns discipline; atomic commits
   prefixed `<id>: `; NEVER push; beacon folds at transitions; done protocol (final commit →
   beacon phase:done → report with evidence). **Tell each W1 Peasant to read its INBOX at boot**
   (open threads below — esp. rb2's classifier-rules thread from rg1).
4. Collect on done: merge --no-ff into repair/comprehensive, selftest 64/64 + panel 25/25, tick
   checklist, push (pull --no-rebase first; folds race constantly).
5. Then W2 → W3 → W4 (rd2a ALONE) → W5 (rd2b) → rr0..rr5 (each alone, sequential). rr5 collection
   → finisher `/simplify` then `/code-review` over the WHOLE run diff → PR train to main →
   promote = run-end (user gate at promote!).

**THEN, in order:**
1. (rr0-rr5 seeding DONE — agents/, waves w6-w11, checklist, count 31 all committed.)
2. (approvals DONE — see above; nothing to ask.)
3. Dispatch W1 (Fix C, same brief pattern as W0 — worktree `<root>/<id>-<slug>`, branch
   `<id>/<slug>` from run-branch tip, atomic commits NO push, beats to
   `/tmp/claude/safe/threadmill/<id>.jsonl`, epoch claim, approval re-check at boot).
   **W1 Peasants MUST read their inboxes at boot** — open threads await them (below).
4. Waves W2→W5, then R waves w6..w11 (rr5 LAST; collect rr5 → immediately promote/run-end).
5. Finisher (user directive): `/simplify` → `/code-review` in that order, ONCE over the whole
   run diff pre-PR (not per-milestone).
6. PR train to `kooropatfa/threadmill` main; close #21/#24/#25/#26 as "absorbed in
   comprehensive-repair" (ra0's absorption note maps them); #22 implemented by ra3; #27/#28
   absorbed per decisions 1004/1205.

**Open cross-agent threads (W1+ Peasants read at boot):** rg3→rd2a purge-ordering; rg3→rb5
S61-retitle; rg3→rc3 SKILL.md fill-line; ra3→rb5 scr-audit selftest; rd0→rb5 symlink-regression
spec (Case A/B); rg1→rb2 **classifier-rules — decision 1001 predicates misclassify the live
`_safe`-model run as INHERITED; rb2 must handle the coordination-record exemption**; rg1→rf2
backlog-format; rg1→rc3 beats-dir-dispatch (SSE liveness needs SAFE_BEATS_DIR + status:working
at dispatch).

## Locked constraints (user-issued, do not relitigate)
- **THREADMILL everywhere; the old name eradicated** (mechanical); the legacy triggers stay as
  invisible compat (confer ruling). Always `safe`, never `ledger` in new prose.
- **Resume survives everything**: back-compat shims first, removal last (rr5); resume-smoke
  selftest case guards it from rr0 onward.
- Machine-wide `.ledger` migration WITHOUT coordination (decision 1502) + breadcrumb
  `MIGRATED.md` in each `.ledger.bak/`.
- Atomic commits; PRs to kooropatfa/threadmill; detailed handoffs (this file) at every phase.

## Known traps (do not re-hit)
- `confer.mjs` via `~/.claude/skills` symlink = silent no-op until promote lands rd0's fix on
  main — ALWAYS invoke bins via the run-worktree realpath (`./skills/threadmill/bin/...`), §11.4.
- agy CLI headless needs `--sandbox --dangerously-skip-permissions` (read_file auto-denied
  otherwise; exit 0 with EMPTY output — check reply size!). codex at high reasoning takes
  6-8 min — run in background, BEACON_CMD_TIMEOUT=560.
- `safe-write` prints "LEDGER_BASE unset" warning — noise; silence with
  `LEDGER_BASE=repair/comprehensive`. Its die() exited 0 once (2026-07-14) — rr1 carries the fix.
- Pushes race Peasant beacon-folds constantly: `git pull --no-rebase gh repair/comprehensive`
  then push, retry once. Normal.
- `.traktor-run.local.json` (run mirror) is UNTRACKED and must stay so (gitignore gap — rr0 fixes).
- The `_safe` worktree git-dir is still literally named `_ledger` (rr4 re-registers it).

## Filesystem context
- Run worktree: `~/projects/threadmill-worktrees/comprehensive-repair` (repair/comprehensive).
- Peasant worktrees W0 (collected, keep until run-end): `<root>/{ra0,ra3,rb1,rc1,rd0,rd1,rf1,rf2,rg1,rg3}-*`.
- Shared write-worktree `~/projects/threadmill-worktrees/_safe` — bins reset it to remote/base
  per write; never hand-edit, never leave detached on a foreign branch.
- MUST-NOT-TOUCH siblings: f1-*..f10-*, m1-*..m4-*, handoff-standard-pr, tscr-impl-pr,
  integration-meeting-controls, `~/.superset/worktrees/**`.
- Symlink farm `~/.claude/skills/*` → MAIN checkout (`/Users/m/projects/threadmill`) until promote.
- Beat tier: `/tmp/claude/safe/threadmill/` (wiped on reboot — idle+no-beat after reboot ≠ dead
  for never-dispatched; check `agents/<id>.json.status`).

## Review & backlog
- PR verdicts: none this epoch (PR train comes after all waves). Deferred:
  `.safe/backlog/20260711-0200-defer-auto-nudge.md`.
- New defect notes for the run: `--beacon` fold leaves top-level `status:"booting"` when
  `beacon.phase:"done"` (orchestrator reads beacon.phase — rc3 territory); S59 (above);
  sandbox EPERM on `_safe` lock for Peasants (each bypassed individually — consider allowlist).
