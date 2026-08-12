---
id: ra1
slug: handoff-fscontext-template
area: scr-save
depends_on:
  - ra0
owns:
  - skills/threadmill/references/handoffs.md
done_when: The canonical handoff template in skills/threadmill/references/handoffs.md opens with a mandatory `## Filesystem context` section (repo ABS path, hard `cd <repo-abs>` required as the first instruction of Next step, sibling MUST-NOT-write list) and docs/handoffs/2026-07-01-confer-plan-panel.md already satisfies that shape without modification.
cites:
  - "§1.1 — handoff carries ## Filesystem context at the TOP + hard cd as first instruction of next_step + siblings that MUST NOT be written"
  - "§1.3 — the 2026-07-01 confer-plan-panel handoff demonstrates the target shape"
  - "§12.1 — completeness MANDATORY (real committed PUSHED files)"
  - "§12.2 — dual-level detail + per-CLI action→tool mapping"
  - "§12.5 — STOP-and-document escalation section"
---
## Scope
Own the canonical handoff template — AND carry the §12 normative sections distilled from PR #25 (ra0 lands the proposal docs; this milestone lands the normative text): Completeness-is-MANDATORY (real committed PUSHED files, every field verbatim), dual-level `↳ DETAIL:` sub-bullets, per-CLI action→tool mapping (Claude/Codex/AGY), and the STOP-and-document escalation obligation (cross-referencing C's durable-capture SKILL.md contract). Then: move `## Filesystem context` from mid-file to the TOP of `references/handoffs.md` (first section after the title), make it mandatory on every scr handoff, and require the repo ABS path with HEAD/branch, a hard `cd <repo-abs>` as the first instruction of Next step, and the sibling-worktrees MUST-NOT-write list — the exact shape the 2026-07-01 confer-plan-panel handoff demonstrates (§1.3).

- LOCKED (§1.1): the section sits at the TOP because /clear resets the shell to the session's original cwd — the reader must hit the `cd` before any other instruction.
- The template's existing mid-file `## Filesystem context` block (repo root / safe dir / worktrees root / siblings) is the raw material — hoist and harden it; do not fork a second section.

## Out of scope
- skills/threadmill-save/SKILL.md runbook wording that enforces this shape at save time (ra4 wires it)
- the resume-side guard that consumes the section (ra2)
- rewriting any historical handoff under docs/handoffs/ (historical records are never rewritten — consensus a600899)
- ledger→safe wording sweep of handoffs.md (Area D's purge owns live-text renames)

## Expected coordination
- Depends on ra0 — the §12 normative text this milestone lands is distilled from the proposal docs ra0 materializes (read the hunks via `git show pr/25:<path>`)
- ra2 and ra4 quote this template's field labels (repo ABS line, MUST-NOT-write list) — land the section names here first
- thread to dispatch-contract (Area C): confirm no rc milestone claims skills/threadmill/references/handoffs.md
