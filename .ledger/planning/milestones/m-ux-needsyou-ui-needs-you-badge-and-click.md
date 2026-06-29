---
id: m-ux-needsyou-ui
slug: needs-you-badge-and-click
depends_on:
  - "m-ux-needsyou-server"
owns:
  - "skills/traktor/bin/panel/dashboard.js"
done_when: "A needs_you run shows a ⚑ chip with the reason in its tooltip; clicking it opens the drill-in drawer with the stop-context (last step, last_cmd+exit, blocked_on, last thread/inbox msg); the drawer's 'Open chat with this Peasant →' button switches to the Chat tab pre-selected on that Peasant; no 'agent'/'Traktor' remains in the touched dashboard strings (rows say Peasant, orchestrator Threadmill)."
---

## Scope
Render needs_you as a calm ⚑ chip on any run (live or dead) carrying it, reason in-tooltip — a distinct 4th dead-state beside safe/finished/abandoned. Clicking a needs-you run/Peasant opens the EXISTING drill-in drawer showing what stopped it (last step, last_cmd+exit, blocked_on, last thread/inbox message — all from the existing /api/agent/detail), plus an "Open chat with this Peasant →" button (panel.showTab + a chat deep-link by run+id). Relabel visible strings: agent rows/sections say "Peasant"; the orchestrator says "Threadmill".

## Out of scope
- The server signal (m-ux-needsyou-server owns the /api/runs shape).
- The chat tab layout (m-ux-chatlayout) and chat sidebar (m-ux-chatside).
- The resume affordance (m-ux-resume — same file, SEQUENCED after this).
- The save baton (m-ctx-baton — same file, sequenced later).
- styles.css beyond a tiny chip hook (coordinate with m-ux-chatlayout if a shared selector).

## Expected coordination
Owns dashboard.js; SEQUENCED before m-ux-resume and m-ctx-baton (one writer at a time on this file). Consumes m-ux-needsyou-server's needs_you/needs_you_reason. Reuses /api/agent/detail + the existing drawer + panel.showTab. The chat deep-link target (run+id) must match what m-ux-chatside's selectTarget expects — thread to confirm.
