---
id: m-ctx-baton
slug: save-baton-in-panel
depends_on:
  - "m-ctx-chart"
  - "m-ctx-scr"
  - "m-ux-needsyou-ui"
  - "m-ux-resume"
owns:
  - "skills/traktor/bin/panel/dashboard.js"
  - "skills/traktor/bin/traktor-panel.mjs"
done_when: "Beside each Peasant's fill chart, a clickable baton with a SAFE (sejf) icon DELIVERS the /threadmill-scr command to that agent (replacing today's soft 'compact-when-ready' thread message); the baton is yellow at ≥75% and red-alarm at ≥95% with the command shown; the receiving agent runs the save→/clear→resume contract."
---

## Scope
Beside each Peasant's fill chart, a clickable baton with a SAFE (sejf) icon that DELIVERS the `/threadmill-scr` command to that agent — one path, the command, replacing today's soft "compact-when-ready" thread message that an agent can miss (it only reads its inbox between steps while alive). Yellow at ≥75%, red alarm at ≥95% with the command visible. Retext the apiCompact server hunk (traktor-panel.mjs:1515-1531) to deliver the `/threadmill-scr` command instead of the prose nudge.

## Out of scope
- The command's internals (m-ctx-scr owns skills/traktor-save/).
- The chart render (m-ctx-chart).
- The needs-you chip (m-ux-needsyou-ui).
- The safe rename (Track B) — but note this is the LAST dashboard.js + traktor-panel.mjs editor, so m-safe-binmv depends on it.

## Expected coordination
Owns the baton hunk of dashboard.js (SEQUENCED last among dashboard editors: needs-you-ui → resume → ctx-chart → ctx-baton) + the apiCompact hunk of traktor-panel.mjs (coordinate with m-ux-needsyou-server + m-safe-discovery's scanLedgerDirs hunk — different functions). m-safe-binmv depends on this landing first.
