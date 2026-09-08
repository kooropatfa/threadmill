---
id: rc2
slug: ban-isolation-worktree-orchestrator-creates
depends_on: ["rc1"]
owns:
  - "skills/threadmill/SKILL.md"
  - "skills/threadmill/references/launch-modes.md"
  - "docs/bugs/2026-07-10-isolation-worktree-detaches-peasants.md"
done_when: "`rg -in 'isolation.*worktree' skills/threadmill/SKILL.md skills/threadmill/references/launch-modes.md` returns ONLY lines that ban/warn against it (zero lines instructing its use); both files carry the mandatory pattern `git worktree add <worktrees_root>/<slug> -b <id>/<slug> <base_branch>` with ready-path-in-prompt; the docs/bugs entry exists with Appendix A verbatim."
cites:
  - "§3.1 — explicit ban in SKILL.md Phase 2 + launch-modes.md"
  - "§3.2 — orchestrator-creates-worktree mandatory pattern"
  - "§3.3 / Appendix A — original familyhub report preserved"
  - "§9.1 — durable bug record written with the fix"
---

## Scope
Fix C. The Auto-mode paragraph in launch-modes.md currently *instructs the bug*: "background sessions (`Agent` tool, `run_in_background: true`, `isolation: \"worktree\"`)" (l.31) — harness worktrees branch from the repo DEFAULT branch, not `run.json.base_branch`, detaching Peasants (Appendix A). Replace with the mandatory pattern: the orchestrator itself runs `git worktree add <worktrees_root>/<slug> -b <id>/<slug> <base_branch>` (fetch-first, base from `run.json.base_branch`) and passes the READY path + branch in the brief; a dispatched Peasant never creates its own worktree — it verifies path/branch/base. Add the explicit ban callout in SKILL.md Phase 2 (distinguishing self-provisioning single-agent runs, where `superpowers:using-git-worktrees` stays correct) AND in launch-modes.md; adjust the "launched agent comes up through Phases 0–2.5" line (l.40-41) to "verifies its pre-created worktree". Write `docs/bugs/2026-07-10-isolation-worktree-detaches-peasants.md` preserving the Appendix A report verbatim + the fix reference.

## Out of scope
- Any bin/tooling enforcement (bootstrap-agents.mjs etc. — area B owns bins).
- Resume-skill dispatch briefs (`skills/threadmill-resume/**` — area A).
- Salvaging the familyhub run's stranded work (that run's job, per planning index non-goals).
- `references/peasant-comms.md` restart/re-dispatch text (area G owns that file); its "same worktree/branch" wording already matches this pattern.

## Expected coordination
Depends on rc1 (edits the same files on top of the merged #24 text; the rc chain serializes all same-file owns). Area D's D2 sweep later re-words ledger→safe across these files — new text written here should already use "safe" naming to minimize D2 churn.
