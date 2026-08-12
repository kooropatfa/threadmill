---
id: 1402
area: comms-fill
raised_by: plan-comms-fill
created: 2026-07-11T03:30:00Z
status: confirmed
recommended: A
chosen: A
confirmed_by: marek
confirmed_at: 2026-07-11T03:22:49Z
affects_milestones: [rg1, rg2]
title: "How the panel presents INHERITED safe records: badge+demote vs hide"
cites: ["§2", "§2.1"]
---

## Question

Per the confer consensus, the panel "additionally filters/marks inherited records at the render
layer (ghosts die in both places)" — bootstrap archives, resume reports, the panel renders. Marked
how?

## Options

- **A (recommended): badge + demote, never hide** — rows flagged `inherited: true` (rg1, per Area
  B's classifier) get an INHERITED badge, are EXCLUDED from live/Peasant counts and the needs-you
  logic, and collapse into a dimmed group. The user still SEES the ghost (it signals a repo whose
  bootstrap-side archival hasn't run) and the panel stays read-only — no archival from the UI,
  matching the consensus that archival fires ONLY in bootstrap.
- **B: hide inherited records entirely** — cleanest counts, but the user loses the visual cue
  that a fork carries a stale committed record, and a mis-classification silently disappears a
  real run (the exact failure class §2's live incident came from, inverted).

## Impact if deferred

rg1 still ships the server flag (needed either way); rg2 defaults to A's badge+demote and can
flip to hide with a one-line render change.
