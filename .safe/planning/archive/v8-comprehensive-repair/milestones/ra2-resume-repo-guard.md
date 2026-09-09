---
id: ra2
slug: resume-repo-guard
area: scr-save
depends_on:
  - ra1
owns:
  - skills/threadmill-resume/SKILL.md
done_when: Following the runbook in a checkout whose realpathed `git rev-parse --show-toplevel` differs from the newest handoff's Filesystem-context repo ABS path (and which is not a registered worktree of the run) prints the exact `cd <repo-abs>` line and stops with zero safe writes, while a registered Peasant worktree of the same run still resumes normally.
cites:
  - "§1.2 — resume guard: handoff repo-abs ≠ current repo → print exact cd and ABORT, report-only, zero writes, no auto-cd (USER DECISION, locked 2026-07-02)"
  - "§1.3 — Filesystem context section shape the guard reads"
---
## Scope
Add the repo-mismatch guard to the resume runbook: before any classification, takeover, or write, read the newest handoff's `## Filesystem context` repo ABS path and compare (realpath both) against the current `git rev-parse --show-toplevel`; on mismatch — unless the cwd is one of this run's registered worktrees per `agents/*.json` or `.agent-session.md` — print the exact `cd <repo-abs>` line and ABORT report-only, zero writes, no auto-cd (LOCKED §1.2). ALSO carry the wording alignment rb3's thread requests: the runbook's existing branch-ownership guard (step 4) quotes decision 1001's predicate and archive names (`run-<base*>-INHERITED.json`) and prints the classifier's exact cd_hint — wording only, resume stays report-only and never archives.

- Extends the existing "Locate the safe" step-4 branch-ownership guard (branch-level) with the path-level check that would have caught the live 2026-07-01 superset-worktree failure; extend, do not replace.
- Handoff missing a `## Filesystem context` section (pre-ra1 handoffs) → guard degrades gracefully to today's branch-ownership check, never crashes.

## Out of scope
- bin-level ownership classifier and INHERITED-record archival (Area B, spec §2 — archival fires only in bootstrap; resume never archives; the 1001 wording alignment above is prose-only, no classifier logic lands here)
- any auto-cd or auto-fix behavior (LOCKED — ABORT + print cd only)
- panel-side filtering/marking of inherited records (Area G)
- the scr write side (ra1/ra3/ra4) and alias mirror regeneration for this skill (ra4)

## Expected coordination
- ra1 canonicalizes the `## Filesystem context` field labels this guard parses — depends_on ra1
- thread to safe-bins (Area B): guard wording quotes the same ownership rules as B's classifier; resume stays report-only (prints cd, never archives) per consensus a600899
