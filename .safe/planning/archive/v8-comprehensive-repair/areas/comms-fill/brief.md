# Brief — plan-comms-fill (Area G)

CHARTER: dashboard comms + context-fill + backlog surfacing. Spec cites: §8 (all), §2
(panel-side inherited filter). Decisions: 14xx range.
PRIMARY OWNS: skills/threadmill/bin/panel/**, bin/threadmill-panel.mjs (API routes),
bin/safe-beat.mjs (thresholds), references/peasant-comms.md.
AUDIT FIRST (exists already): panel chat tab (v7 m-b1..b5, SSE), threads --send/--reply,
context-fill on every beat (f5) + *.metrics.jsonl. Then the DELTA:
- chat e2e: panel send → durable thread/inbox → agent reply → live render (test + fix gaps);
- fill thresholds: alert in dashboard + "/clear now" vs "/t-scr now" recommendation; Peasants AND
  orchestrator report fill (explicit orchestrator path); drop stale --report-fill doc mentions;
- backlog list rendered in panel (format from F: timestamp-prefix files in .safe/backlog/ — thread);
- panel filters/marks INHERITED safe records (classifier rules from B — thread; ghosts die at
  render layer too).
LOCKED consensus: §8.4 auto-nudge NOT built — F writes the deferral ticket; do not scope it.
DELIVER: milestones rg1..rgN; panel is file-copy at runtime — note the restart requirement in
done_when of panel milestones.
