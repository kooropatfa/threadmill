---
id: m-ux-resume
slug: resume-from-panel-show-command
depends_on:
  - "m-ux-needsyou-ui"
owns:
  - "skills/traktor/bin/panel/dashboard.js"
done_when: "Clicking Resume on a stopped run (and in the drawer) reveals the correct copyable command — `cd <worktree> && claude` then `/threadmill-resume` — carrying that run's branch+worktree; pasting it in a terminal resumes the run; no /api auto-launch added."
---

## Scope
Add a "Resume" affordance on every stopped run and in the drill-in drawer that reveals the exact copyable command (`cd <worktree> && claude`, then `/threadmill-resume`) with the run's branch+worktree and a one-line "this continues the run from where it died; nothing is lost (work is in git)". Reuse and retext `continuationCommand()` (dashboard.js:331, currently emits "traktor resume") to `/threadmill-resume`. No /api/resume auto-launch this pass — show-the-command only.

## Out of scope
- An /api/resume route that auto-launches the takeover (DEFERRED — D2).
- Changing the traktor-resume skill itself.
- The needs-you signal/chip (m-ux-needsyou-server / m-ux-needsyou-ui).
- The save baton (m-ctx-baton).

## Expected coordination
Owns the resume hunk of dashboard.js — SEQUENCED strictly after m-ux-needsyou-ui (same file, one writer at a time), and before m-ctx-baton. Reuses continuationCommand(); each stopped run already exposes worktree+branch from /api/runs.
