---
id: 1001-safe-bins-classifier-single-source
area: safe-bins
raised_by: plan-safe-bins
created: 2026-07-11T00:40:00Z
status: confirmed
recommended: shared-bin
chosen: shared-bin
confirmed_by: marek
confirmed_at: 2026-07-11T03:22:49Z
affects_milestones: [rb2-ownership-classifier, rb3-fork-ritual-resume-align, rb4-safe-push-impl, rb5-selftest-coverage, rg1-panel-server-chat-e2e, ra2-resume-repo-guard]
artifact: null
options:
  - key: shared-bin
    label: New bin skills/threadmill/bin/safe-ownership.mjs (CLI --json + importable), spawned by bootstrap; resume runbook and panel call/mirror it
    tradeoff: one normative implementation, three consumers; +1 file; recommended
  - key: inline-bootstrap
    label: Predicate inline in bootstrap-agents.mjs only; resume (A) and panel (G) reimplement from the published rules
    tradeoff: no new file; three drifting implementations of a correctness-critical predicate
  - key: safe-write-mode
    label: A --classify read-only mode on safe-write.mjs
    tradeoff: reuses existing plumbing; bloats the already-1258-line single-writer tool and collides with rb4's owns
---
## Decision
Where does the LOCKED ownership classifier live, and what are its exact normative rules (this file doubles as the canonical predicate publication for areas A and G)?

## Why this matters now
rb2 cannot scope owns/done_when without fixing the classifier's home; area G's panel filter and area A's resume alignment consume the same predicate and must not drift from it.

## Recommendation & assumption (planning proceeds under this)
`shared-bin`. Normative rules (LOCKED by confer a600899; edge-case rulings below are this decision's additions):

Given a safe record R rooted at `<SAFE>` (`.safe` preferred, `.ledger` legacy) inside checkout W:
- `current_branch` = `git -C W rev-parse --abbrev-ref HEAD`; detached HEAD ⇒ predicate 1 is false, fall through.
- `canonical_cwd` = `fs.realpathSync` of the classifying process's cwd.
- R is **OWNED** iff ANY of:
  1. `current_branch` === `run.json.base_branch` (exact string equality);
  2. some `agents/*.json` A has `A.branch === current_branch`, OR `A.worktree` non-null with `realpath(A.worktree) === canonical_cwd`;
  3. `W/.agent-session.md` exists with `agent-id: <id>` and an `agents/<id>-*.json` exists in R.
- Otherwise R is **INHERITED**.
- No `run.json` in R ⇒ UNCLASSIFIED/fresh — bootstrap continues, panel shows no run, never a ghost.
- `run.json` unreadable or missing `base_branch` ⇒ bootstrap DIES with a manual-resolution message (never archives what it cannot read); panel marks INHERITED-unreadable.
- Archive naming: `run-<base*>-INHERITED.json`, `agents-<base*>-INHERITED/`, where `<base*>` = `base_branch` with every char outside `[A-Za-z0-9._-]` replaced by `-` (branch names contain `/`); if the target exists (double fork), append `-<YYYYMMDDTHHMMSSZ>`.
- Archival fires ONLY in bootstrap; resume reports + prints the exact `cd`; the panel filters/marks at the render layer.

CLI shape assumed: `node safe-ownership.mjs [--safe-root <dir>] --json` → `{verdict, reason, matched_predicate, base_branch, current_branch, cd_hint}`.
