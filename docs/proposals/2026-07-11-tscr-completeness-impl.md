# Proposal (impl): make /threadmill-save-clear-resume enforce handoff completeness

**Status:** proposal (human merges). Sibling to the standard-doc PR (`docs/handoff-completeness-standard`
→ `references/handoffs.md`). This PR is the COMMAND side: concrete `/t-scr` edits so the save actually
enforces what the standard now requires. Informed by a live cross-model review (2026-07-11): Codex
(gpt-5.5) dry-ran a real handoff and named the exact gaps a picker-upper hits; those gaps drive the
checks below (not guessed ones).

## What this PR changes
`skills/threadmill-save/SKILL.md`:
- **Pre-write checklist gains items 5-6:** (5) enumerate every PROMISED deliverable — each must become
  a real committed+pushed file, never a "todo" line; (6) include per-CLI action→tool mapping and flag
  any source OUTSIDE the repo (e.g. `~/Downloads` assets) as needing read-access — a sandboxed
  successor that can't read it is blocked. Both were REAL blockers a foreign reviewer hit.
- **"Verify before clearing" becomes a hard 5-point gate:** (1) `git status --porcelain` empty; (2)
  branch not ahead of remote (`git rev-list @{u}..HEAD` empty — PUSH mandatory, not just commit); (3)
  every promised deliverable is a real pushed file (grep for TODO/skeleton); (4) `scr-audit.mjs` exit 0
  if present; (5) beacon epoch fence not rejected. Any fail → STOP, fix, re-verify; never a softer
  fallback.

## Why (real failures this prevents)
- A brief left untracked would vanish on `/clear` (hit this session — caught only by manual check).
- Deliverables left as handoff prose ("to do after clear") instead of files (hit this session).
- Local commits never pushed = invisible to a successor on another machine/account.
- A handoff whose per-CLI table was guessed (Codex does NOT have `run_command`) would mislead the
  picker-upper; a handoff that assumes repo-local assets blocks a sandboxed agent on out-of-repo files.

## Relationship to other PRs
- Standard doc: this repo `references/handoffs.md` (PR `docs/handoff-completeness-standard` / #25 line).
- Audit bin `bin/scr-audit.mjs`: seeded by PR #22; the machine checks referenced in gate point 4 land
  there. This PR is the SKILL wiring; #22 is the bin. Unify at merge, don't fork.
- `comprehensive-repair` area A (scr-save: ra1/ra3/ra4) overlaps intentionally — merging agent distills.

## Boundary
Skill wiring only (no bin added here — scr-audit.mjs is #22's). Agent authors; gate verifies; human
merges. Resume side unchanged.
