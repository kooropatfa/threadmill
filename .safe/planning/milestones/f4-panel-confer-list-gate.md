---
id: f4
slug: panel-confer-list-gate
depends_on:
  - f2
owns:
  - skills/threadmill/bin/panel/confer.js
  - skills/threadmill/bin/threadmill-panel.mjs
done_when: /api/confer/list entries carry the U2 `plan` link and a panel-computed review_ready flag; the confer tab distinguishes in-progress-no-plan from with-plan and shows a "ready to review" badge ONLY when the bound confer reads CONSENSUS.
---
## Scope
Extend the confer tab (list + live SSE transcript + judge banner already work). U4 delta: (a) `/api/confer/list` carries the `plan` link from the confer record `plan:` field (0402; null = in-progress-no-plan); (b) a `review_ready` flag COMPUTED panel-side = plan-has-confer_id AND confer-is-CONSENSUS (0401 — single source, badge can't lie); (c) render link + badge in confer.js. Transport unchanged (0403 reuse SSE+backfill). Owns scoped to /api/confer/* functions + panel/confer.js.

## Done when
List entries carry `plan` + panel-computed `review_ready`; the tab shows in-progress-no-plan distinctly and a review-ready badge only on CONSENSUS.

## Out of scope
- Any new confer transport (SSE + backfill reused).
- The confer_id/plan schema itself (F2).
- pp stamping confer_id (F3).
- context-fill / /api/agent/beats (F5 feeds it, doesn't share).
- threadmill-panel.mjs functions OUTSIDE /api/confer/* (only those three are in scope).

## Expected coordination
Depends on F2 (reads its `confer_id`/`plan` fields + join, verbatim). Consensus comes from confer.mjs --judge (attention:CONSENSUS / record status:consensus) — reused, not reimplemented. Shares threadmill-panel.mjs with nobody else this run (F5 doesn't touch it) — but the file is large; stay within the /api/confer/* functions.
