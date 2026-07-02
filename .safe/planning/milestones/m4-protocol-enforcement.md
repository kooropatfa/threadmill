---
id: m4
slug: protocol-enforcement
owns:
  - skills/threadmill/references/ledger-protocol.md
  - skills/threadmill/references/launch-modes.md
depends_on: ["m1"]
done_when: "ledger-protocol.md boot-ritual step 8 and the launch-modes.md wave runbook both carry the fetch-first approval re-check with waiting_for_human semantics, approvals/ appears in the safe tree and end-of-run cleanup, and launch-modes.md states the one-run-at-a-time human practice"
cites:
  - "decision:0501-gate-approval-record"
  - "decision:0502-gate-complexity-tiering"
  - "decision:0503-gate-spec-staleness"
  - "decision:0701-throttle-default-policy"
---
## Scope
Wire enforcement into the protocol docs: ledger-protocol.md adds `approvals/` to the safe tree, a "Ready-to-build gate" section (humans grant via a printed `safe-write --stage` one-liner; agents never self-approve or de-escalate), boot-ritual step 8 re-checking approval fetch-first (unmet → `waiting_for_human` + `blocked_on approval:<id>`), and `approvals/*` in end-of-run cleanup; launch-modes.md launches or prints paste-blocks only for approved members, fires asks one wave early, escalates on sha-stale, and states parallelism across runs is a human practice — prefer one live run at a time.

## Out of scope
- The knob and record shapes themselves (frozen in m1)
- bootstrap-agents.mjs behavior (m3)
- Per-run Peasant caps or wave chunking (rejected in decision 0701 — no knob ships)
- Board/Slack/PM-interview delivery of the ask (comms — PARKED until the team board exists; terminal is the delivery channel for now)

## Expected coordination
- Depends on m1's frozen contract vocabulary; the ask text this milestone specifies is what a future comms milestone will relay to the board when unparked
