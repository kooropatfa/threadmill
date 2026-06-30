---
id: m-ctx-scr
slug: safe-compact-resume-command
depends_on: []
owns:
  - "skills/traktor-save/SKILL.md"
done_when: "Running /threadmill-scr (or /threadmill-safe-compact-resume) in an agent session writes a complete resume-ready handoff to .safe in EXACTLY the shape /threadmill-resume consumes, then the agent /clear's and resumes from it losslessly; a symmetry check confirms /threadmill-resume reads exactly what /threadmill-scr wrote."
---

## Scope
Add the new mini-skill `skills/traktor-save/SKILL.md` defining `/threadmill-safe-compact-resume` (alias `/threadmill-scr`; dual-trigger `/traktor-save`/`/traktor-scr` too). A HARD CONTRACT, save→/clear→resume (NOT /compact): the agent, while it still holds full context, writes a complete resume-ready handoff to `.safe` in EXACTLY the shape `/threadmill-resume` reads (docs/handoffs/<date>-<slug>.md + agents/<id>.json resume.next_step + checklist section), then runs `/clear` (free zeroing — no model-summary token burn), then re-reads its OWN fresh `.safe` handoff and resumes from next_step. Verify save↔resume symmetry against traktor-resume/SKILL.md (read-only).

## Out of scope
- The chart (m-ctx-chart / m-ctx-report).
- The panel save baton wiring (m-ctx-baton).
- Auto-launching a successor agent (the same agent resumes).
- Editing traktor-resume/SKILL.md (read-only reference for symmetry).

## Expected coordination
A NEW file, disjoint — Wave 1 root. Mirrors the existing mini-skill shape (name + dual triggers, like traktor-resume/traktor-report). The handoff format MUST match what traktor-resume reads (docs/handoffs + resume.next_step + checklist) — that symmetry is the done_when. m-ctx-baton delivers this command from the panel.
