---
id: rg2
slug: fill-alerts-dashboard
depends_on:
  - rg1
owns:
  - skills/threadmill/bin/panel/dashboard.js
done_when: Against the WORKTREE panel instance launched on an ephemeral --port (never 4317 — the singleton there serves MAIN-checkout code; hard-reload the tab), with fixture metrics series: an agent crossing 0.75/0.95 shows a run-level context-fill alert carrying the decision-1401 '/clear now' vs '/t-scr now' recommendation; a traktor.metrics.jsonl fixture renders an orchestrator fill meter on the run row; an estimated-zero (unknown) fill renders as 'no data', not 0%; and runs flagged `inherited: true` by /api/runs render badged per decision 1402 and are excluded from live counts — verified by DOM-level assertions added to rg1's panel-selftest via thread (preferred; curl alone cannot see client-rendered DOM) or, failing that, a recorded manual browser check per criterion in the milestone branch's commit message.
cites:
  - "§8.2 — fill thresholds → dashboard alert + '/clear now' vs '/t-scr now' recommendation; orchestrator fill surfaced"
  - "§2 — panel-side inherited filter (render half: ghosts die at the render layer)"
  - "decision:1401"
  - "decision:1402"
  - "decision:1404"
---
## Scope

Own the dashboard render layer for the fill + ghost delta. Extend the existing 75/95 baton/banner
(dashboard.js:69-70) with an explicit run-level alert and the "/clear now" vs "/t-scr now"
recommendation per decision 1401 (cheap resume-freshness heuristic off `/api/agent/detail` /
`/api/safe/run` — the safe-named alias rg1 adds; never deepen usage of the legacy
`/api/ledger/run` name in new code). Render the ORCHESTRATOR's fill from `GET /api/agent/beats?id=traktor`
(route already id-generic) as a run-row meter. Render fill-unknown (estimated zero) as "no data"
per decision 1404. Badge + demote runs `/api/runs` marks `inherited: true` (rg1) per decision
1402, excluding them from live counts.

## Out of scope

- §8.4 auto-nudge (inbox ping at threshold) — DEFERRED per decision 1405; Area F writes the
  ticket. The alert here is display-only; the existing manual baton stays the delivery path.
- Any server-side change (`threadmill-panel.mjs` is rg1's) and any reporting-side change
  (`safe-beat.mjs`/docs are rg3's).
- Making thresholds configurable via field.yml — keep the existing hardcoded 0.75/0.95; raise a
  backlog ticket only if review asks.
- The scr-audit completeness logic itself (Area A) — the panel uses only a cheap approximation.

## Expected coordination

- **rg1** must land first: `inherited` flag + honest counts on `/api/runs` come from it.
- **Area A (scr-save)**: thread `clear-vs-scr-copy` — align the recommendation wording and the
  freshness heuristic with scr-audit's completeness signals so the panel never recommends a bare
  /clear that A's audit would fail.
- **rg3** defines when agents pass real `--fill` values; until real values flow, the alert fires
  only on fixtures — state this plainly in the alert's "estimated" styling (decision 1404).
- **Panel is a runtime file-copy**: restart the panel (and hard-reload the browser tab) after
  edits before any verification.
