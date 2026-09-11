---
id: 20260911-1350-the-fill-rule-has-two-strategies-safe-table-copies-what-panel-metrics-slices
title: "Decision 1404's unknown-fill rule is shared two opposite ways: safe-table hand-copies it, panel-metrics slices dashboard.js's PURE-CORE with new Function in production"
status: open
tracked_by: "unassigned"
type: refactor
priority: low
created: 2026-09-11T13:51:00Z
updated: 2026-09-11T13:51:00Z
origin: "run:clear-the-shelf · cs14 /simplify (reuse + simplification + altitude agents, independently)"
cites: ["backlog:20260808-0400-safe-table-rows-carry-no-metrics", "backlog:20260711-0200-defer-auto-nudge"]
---
id: bk-the-fill-rule-has-two-strategies
slug: the-fill-rule-has-two-strategies-safe-table-copies-what-panel-metrics-slices
scope: The §8.2/1404 fill rules live in bin/panel/dashboard.js's PURE-CORE region. In this run two
  new readers needed them and took opposite routes. safe-table.mjs (`fillIsUnknown`, `newestMetrics`)
  re-states the rule by hand with a comment saying it is "exactly the dashboard's" — nothing ties the
  copy to the original. panel-metrics.mjs (`loadFillCore`) refuses a copy on principle and instead
  regex-slices the region out of dashboard.js by its comment markers and evaluates it with
  `new Function` at runtime — so the nudge depends on comment markers and on the region using no
  outside name, and a break shows only when the nudge fires. panel-selftest does the same slice.
owns:
  - skills/threadmill/bin/panel/dashboard.js (the PURE-CORE region only)
  - skills/threadmill/bin/safe-table.mjs (newestMetrics / fillIsUnknown)
  - skills/threadmill/bin/panel-metrics.mjs (loadFillCore)
  - skills/threadmill/bin/panel-selftest.mjs (the core slice)
done_when: The fill rules have ONE definition that every reader imports — e.g. an ES module
  (`bin/panel/fill-core.mjs`, served to the browser as a module and imported by dashboard.js,
  panel-metrics, safe-table and panel-selftest) — no reader slices source text or re-states the rule,
  and panel-selftest + the S111-cs9 nudge scenarios stay green.
out_of_scope:
  - The rules themselves (1401/1404/1405, cs7's hasFillSignal gate).
  - The panel's rendering, and the per-beat metrics child.
  - Moving anything into bin/lib that reads a file at import time (§2 inertness).

## Repro

`rg -n "fillIsUnknown" skills/threadmill/bin/safe-table.mjs skills/threadmill/bin/panel/dashboard.js`
— two definitions. `rg -n "PURE-CORE BEGIN" skills/threadmill/bin/panel-metrics.mjs` — a production
bin parsing another file's comments to find code to evaluate.

## Proposed fix

Lift the PURE-CORE into `bin/panel/fill-core.mjs` (plain ESM, no DOM); dashboard.js imports it
(`app.js` already loads feature files as `type="module"` and the server serves `.mjs`);
panel-metrics, safe-table and panel-selftest `import` it. Found independently by three /simplify
agents (reuse, simplification, altitude) at the run's pr_gate; skipped there as larger than a cleanup.
