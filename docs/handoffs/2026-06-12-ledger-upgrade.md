# Handoff — Ledger upgrade (two-tier telemetry, resume/report commands, messaging, locks)

> Live handoff for the run started 2026-06-12. Updated + committed at every material transition.

## STATUS (update on every material transition)

- **Last updated:** 2026-06-12 — **RUN COMPLETE.** All 8 milestones done; wave-2 branches
  (`worktree-wf_bbba2928-c2f-1…-6`) merged into `hooper/workflow-viz`; m8 integration landed
  (SKILL.md `761f6e9`, README `8dfaec1`); `ledger-selftest.mjs` verified **30/30 PASS, 0 FAIL,
  0 SKIP**; rename grep clean; three skill symlinks installed
  (`threadmill`, `threadmill-resume`, `threadmill-report` — under the names they carried then).
  Released (branch pushed).
- **Branch:** `hooper/workflow-viz` (this repo, `/Users/m/projects/traktor`)
- **Phase:** done
- **Orchestra:** m1–m8 ✅ (m2: 10 commits · m3: 1 · m4: 4 · m5: 8 · m6: 1 · m7: 5 · m8: 2)
- **Blocked on:** nothing
- **Next step (cleanup, needs user yes):** delete this handoff; delete merged
  `worktree-wf_bbba2928-c2f-*` branches + their worktrees under `.claude/worktrees/`; remove the
  run's beat dir under `/tmp/claude/ledger/`.

## The ask (distilled intent)

Approved plan (self-contained; the plan file is no longer in `~/.claude/plans/`). Summary:
rename `.agents-hub/`→`.ledger/` ("The Ledger"); two-tier telemetry (local minute-grade beat jsonl +
git tier for material transitions only — field-report fix, no default-branch spam); `/threadmill-resume`
+ `/threadmill-report` mini-skills; status table v2 via `ledger-table.mjs` (wt/diff/attn columns);
messaging one-liners (`--send/--reply/--inbox`) + local inbox fast lane with acks; lock fixes G1–G10
(minus G9) + `--suspect-lock/--check-lock`; safety invariants I1–I4 (CAS takeover, epoch fence,
reset-and-rerun push, takeover-as-first-write); end-of-run "clean the ledger?" ritual;
`ledger-selftest.mjs` S1–S30 proves it all.

Design logs (if still present): `/tmp/claude-501/design-designA.md`, `design-designB.md`,
`design-review.md`.

## Task list

- [ ] m1 `ledger-rename` — wave 1, solo, main tree
- [ ] m2 `state-shapes` — wave 2 (field-yml-schema.md, ledger-protocol.md)
- [ ] m3 `resume-command` — wave 2 (skills/threadmill-resume/, new)
- [ ] m4 `status-table-v2` — wave 2 (peasant-comms.md)
- [ ] m5 `ledger-tools + selftest` — wave 2 (bin/**)
- [ ] m6 `report-command` — wave 2 (skills/threadmill-report/, new)
- [ ] m7 `lifecycle-docs` — wave 2 (handoffs.md, launch-modes.md, remediation.md)
- [ ] m8 `core-integration` — wave 3, solo (SKILL.md, README.md) + selftest green + push

## Decisions made (and why)

- Full rename incl. dir/script/reference names — user decision (consistency with "The Ledger").
- Commands as sibling mini-skills, not a plugin — matches symlink distribution.
- Two-tier Ledger — field report 2026-06-11/12: minute-cadence git folds are master spam; beats go
  to `local_beats_dir` (off-git), git gets material transitions + ≥10 min safety fold.
- Execution: in-session parallel subagents (worktree-isolated, wave 2) instead of the full hub
  protocol — we are rewriting that very machinery; running the old protocol mid-rewrite invites
  confusion. Run-handoff discipline kept.

## Notes for a successor

- Out of scope, do NOT touch: `docs/03-hosting-comparison.html` (untracked, other workstream),
  modified `docs/superpowers/specs/2026-06-08-superset-launch-test-log.md`, local `main`.
- Wave-2 owns are disjoint per milestone — see plan §Milestones. Merge wave-2 branches into
  `hooper/workflow-viz` sequentially (disjoint files → clean merges) before m8.
- Commit style: `feat(<skill>):`/`docs(<skill>):`/`fix(<skill>):`, atomic, stage by name,
  trailer `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`.
- Selftest must pass before push: `node skills/threadmill/bin/ledger-selftest.mjs`.
