# Handoff — comprehensive-repair: successor takeover + rebrand amendment (traktor→threadmill)

## STATUS (read this first)

Written 2026-08-06 by the successor Threadmill
(`comprehensive-repair-orchestrator-successor-2026-08-06T2249`, takeover commit `f890249`).
Run: `comprehensive-repair`, branch `repair/comprehensive`, remote `gh`, launch_mode `auto`.

State at this handoff:
1. **Takeover complete** — predecessor `comprehensive-repair-orchestrator-2026-07-13` died at the
   W0 threshold (usage limit) before dispatching anything. CAS takeover landed at `f890249`.
2. **W0 engineer approvals recorded** — all 10 records in `.safe/approvals/` (explicit user
   approval relayed, decision 0501). Wave 0 = ra0, ra3, rb1, rc1, rd0, rd1, rf1, rf2, rg1, rg3.
3. **W0 dispatch in progress/done** — check `agents/*.json` status fields + beat tails in
   `/tmp/claude/safe/threadmill/<id>.jsonl`. Worktrees at
   `~/projects/threadmill-worktrees/<id>-<slug>`, branch `<id>/<slug>` forked from
   `repair/comprehensive`. Fix C pattern: Peasant commits atomically, NEVER pushes; the
   orchestrator merges the milestone branch back and runs the selftest post-merge.
4. **SCOPE AMENDMENT (user directive 2026-08-06): full traktor→threadmill rebrand is now IN
   scope** — as NEW area R milestones in this same run, waves AFTER rd2a/rd2b. The 25 approved
   specs are NOT edited (approvals stay valid). Planning for area R runs under
   `.safe/planning/` (t-pp amendment); see `index.md` § "Area R" + decisions 1501-1503.
5. **Confer over the rebrand approach**: codex (gpt-5.5) + agy (Gemini 3.1 Pro) — consented by
   the user (ask-once satisfied 2026-08-06). If no confer record exists yet under
   `.safe/confer/`, the confer had not started/finished — re-run it before decomposing area R.

## Locked constraints (user-issued, do not relitigate)

- **THREADMILL everywhere.** `traktor` is to be eradicated: skills, aliases, install scripts,
  bin paths, schema keys (`run.json.traktor`, `AGENT_ID=traktor`), commit prefixes, trigger
  phrases. Always `safe`, never `ledger`.
- **Resume must survive the rebrand.** `/t-resume` + handoffs must work at EVERY commit during
  the repair — back-compat shims first, removal of shims LAST (separate final milestone).
  A continuator agent must be able to resume from this handoff mid-rebrand.
- **Machine-wide ledger→safe migration WITHOUT coordinating with other agents** (user:
  "chuj z nimi") — any repo/agent still holding `.ledger` records gets migrated; stragglers
  adapt or continuators finish it for them. Supersedes v9's "must not break other projects'
  live .ledger runs" caution. (Decision 1502.)
- Atomic commits; every fix also lands as PRs to `kooropatfa/threadmill` (promote phase).

## How to resume (continuator quickstart)

1. `cd ~/projects/threadmill-worktrees/comprehensive-repair && /threadmill-resume` — it reads
   this handoff, classifies agents from beats+git, CAS-takes-over if the orchestrator is dead.
2. Beat dir: `/tmp/claude/safe/threadmill/` (wiped on reboot — absence of beats + idle statuses
   means "not yet dispatched" for W1+, or "machine restarted" for W0; check
   `agents/<id>.json.status`: `dispatched`/`working` + no beat = dead → re-dispatch per
   /threadmill-resume brief).
3. Known traps fixed by this successor (do not re-hit them):
   - Inherited `.ledger/` (v9 ghost run) blocked all safe writes → archived to `.ledger.bak/`
     (commit `8fb2224`, sanctioned per decision 1203). `.ledger.bak/` STAYS (user backup).
   - The shared write-worktree `~/projects/threadmill-worktrees/_safe` (git-dir name `_ledger`!)
     was stuck detached on v9 commit `b066993` → reset to `repair/comprehensive`. If safe-write
     ever reports base `traktor-v7-smooth-chat-rebrand` again, re-check that worktree FIRST.
   - `safe-write.mjs` die() on ambiguity printed the error but exited 0 in one path (observed
     2026-07-14, silent-exit class — same family as rd0's guard bug). Noted for rb5/rd0.
   - `.traktor-run.local.json` (run mirror) is NOT gitignored (`.gitignore` has
     `.agent-*.local.json` only) — keep it untracked, never commit it; add to .gitignore in a
     rebrand milestone.

## Filesystem context

- Run worktree: `~/projects/threadmill-worktrees/comprehensive-repair` (repair/comprehensive).
- Shared write-worktree: `~/projects/threadmill-worktrees/_safe` — bins fetch+reset it to
  remote/base on every write. DO NOT hand-edit; DO NOT leave it detached on a foreign branch.
- Sibling worktrees that MUST NOT be written by this run: `f1-*`…`f10-*`, `m1-*`…`m4-*`,
  `handoff-standard-pr`, `tscr-impl-pr`, `integration-meeting-controls` (other runs' remains),
  plus `~/.superset/worktrees/**` (user's own sessions).
- Symlink farm `~/.claude/skills/*` → `/Users/m/projects/threadmill/skills/*` (MAIN checkout,
  not this worktree). Tests must invoke bins via the run-worktree realpath (§11.4).

## Review & backlog

- No PR verdicts yet this epoch. Deferred: `.safe/backlog/20260711-0200-defer-auto-nudge.md`.
- Rebrand planning decisions live in `.safe/planning/decisions/15xx-*`.
