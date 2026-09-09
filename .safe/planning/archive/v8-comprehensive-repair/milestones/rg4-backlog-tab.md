---
id: rg4
slug: backlog-tab
depends_on:
  - rg1
owns:
  - skills/threadmill/bin/panel/backlog.js
  - skills/threadmill/bin/panel/index.html
  - skills/threadmill/bin/panel/app.js
  - skills/threadmill/bin/panel/styles.css
done_when: Against the WORKTREE panel instance on an ephemeral --port (never 4317 — the singleton serves MAIN-checkout code), the panel's Backlog surface (own tab per decision 1403) lists a fixture `.safe/backlog/` of timestamp-prefix tickets newest-first showing id/title/status/type/priority from frontmatter via rg1's GET /api/backlog, renders a clean empty state when the dir is missing or empty, and existing tabs still load unchanged.
cites:
  - "§8.3 — backlog list rendered in the dashboard (ticket format from §7.3)"
  - "§7.3 — backlog as first-class safe citizen (render side only)"
  - "decision:1403"
---
## Scope

Own the read-only backlog UI as a self-contained panel module (new `backlog.js` + nav
registration in index.html/app.js + shared-stylesheet additions), consuming rg1's
`GET /api/backlog`. Render one row per ticket: timestamp-prefix id, title, status, type,
priority, origin, cites — newest-first by filename prefix (the confer-locked format from Area F,
§7.3). Frontmatter keys the format later adds must pass through harmlessly. Placement: own
top-level Backlog tab (decision 1403 CONFIRMED). Read-only: no create/edit/resolve actions in
this milestone.

## Out of scope

- Ticket creation/editing/resolution from the panel — read-only v1; write paths stay
  `safe-write.mjs`/agents.
- The backlog format definition and its reference doc (Area F owns §7.3) — this milestone renders
  whatever F specifies, tolerating unknown keys.
- Any `threadmill-panel.mjs` edit (rg1 owns the API) and any `dashboard.js` edit (rg2's file).
- §8.4 auto-nudge deferral ticket CONTENT (Area F writes it) — this milestone merely renders it
  as the first real ticket when present.

## Expected coordination

- **rg1** provides `/api/backlog`; depends_on it.
- **Area F (safe-architecture)**: thread `backlog-format` (shared with rg1) — confirm final
  frontmatter keys + the reference doc name to cite in UI tooltips; F's §8.4 deferral ticket is
  the natural live fixture.
- **Panel is a runtime file-copy**: restart the panel server and hard-reload before verification.
