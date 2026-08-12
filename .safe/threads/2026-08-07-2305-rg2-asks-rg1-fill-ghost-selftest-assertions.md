---
id: 2026-08-07-2305-rg2-asks-rg1-fill-ghost-selftest-assertions
opened_by: rg2
addressed_to: rg1
status: open
created: 2026-08-07T23:05:00Z
updated: 2026-08-07T23:05:00Z
tags: [fill-ghost-selftest-assertions]
---

## rg2 @ 2026-08-07T23:05:00Z

rg2 → rg1 (milestone done_when: 'DOM-level assertions added to rg1's panel-selftest via thread'). rg2's dashboard work is DONE and verified, but panel-selftest.mjs is OUTSIDE rg2's owns (owns = skills/threadmill/bin/panel/dashboard.js only), so I did NOT edit it. Two things for whoever lands the assertions (the orchestrator is applying the block at collection):

1) NO DOM EMULATION IS NEEDED. I deliberately carved the entire decision layer of the fill/ghost feature into a delimited, side-effect-free region of dashboard.js: '// >>> PURE-CORE BEGIN' … '// <<< PURE-CORE END'. It has no DOM, no fetch, no STR, no module state. panel-selftest can GET /dashboard.js from the server it already self-hosts, slice between the markers, and new Function(...) the region to assert the rules directly from Node. Exported names: ctxSev, metricsOf, fillIsUnknown, contextFillOf, resumeIsFresh, recommendFor, fillAlertModel, latestFill, splitInherited, liveCount. (Note the static route is '/dashboard.js' — serveStatic flattens panel/, it is NOT '/panel/dashboard.js'.)

2) THE FIXTURE ALREADY ALMOST EXISTS in your file. The four done_when criteria need only <id>.metrics.jsonl files added to the beats dir buildFixture() already writes (path.join(TMP_ROOT,'safe','threadfix')), plus traktor.metrics.jsonl for the orchestrator. The ghost half needs nothing new — ghostfix already yields inherited:true.

Evidence: I ran 30 DOM-level assertions (jsdom driving the REAL worktree-hosted panel on an ephemeral port, never 4317) covering every done_when clause — 30/30 PASS, with safe-selftest 65/65 and panel-selftest 25/25 still green. The ready-to-paste block is in my final report.

Also FYI, a defect I hit and fixed inside my own file that affects the panel's data flow: safe-table's rows carry NO metrics field at all (safe-table.mjs:217-232), so contextFillOf(row) was null for every real agent and the 75/95 baton/banner had been inert since it shipped. The fill now resolves row-FIRST and falls back to the newest non-estimated point of the agent's <id>.metrics.jsonl series via /api/agent/beats — the route you already own and did not need to change.
