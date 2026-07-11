---
id: 1403
area: comms-fill
raised_by: plan-comms-fill
created: 2026-07-11T03:30:00Z
status: confirmed
recommended: A
chosen: A
confirmed_by: marek
confirmed_at: 2026-07-11T03:22:49Z
affects_milestones: [rg4]
title: "Backlog list placement in the panel: own tab vs dashboard section"
cites: ["§8.3"]
---

## Question

§8.3: "Backlog list rendered in the dashboard." The panel is tab-structured (dashboard / chat /
confer / config), and `dashboard.js` is a single file owned by rg2 while the backlog UI is rg4.
Where does the list live?

## Options

- **A (recommended): its own top-level Backlog tab** — a self-contained module (`panel/backlog.js`),
  zero collision with dashboard.js, matches how chat/confer landed as tabs, and reads §8.3's
  "the dashboard" as "the control panel" (consistent with §8.1's usage "live from the dashboard"
  meaning the panel). Scales when §7.3 makes the backlog first-class.
- **B: a section inside the dashboard tab** — literal reading of §8.3; but it forces either rg4
  edits to rg2's file (owns collision) or an awkward cross-module mount, and crowds the run grid.

## Impact if deferred

rg4 builds the module either way; only the mount point differs. Default A.
