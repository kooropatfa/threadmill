---
id: m4
slug: protocol-enforcement
owns:
  - skills/threadmill/references/ledger-protocol.md
  - skills/threadmill/references/launch-modes.md
depends_on: ["m1"]
done_when: "ledger-protocol.md boot-ritual step 8 and the launch-modes.md wave runbook both carry the fetch-first approval re-check with waiting_for_human semantics plus the material-transition (fold/PR-gate) re-check and the fail-closed missing-approval rule, approvals/ appears in the safe tree and end-of-run cleanup, and launch-modes.md states the one-run-at-a-time human practice"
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
- Per-run Peasant caps or wave chunking (decision 0701 — cut)
- Board/Slack/PM-interview delivery of the ask (comms — PARKED until the team board exists; terminal is the delivery channel for now)

## Expected coordination
- The ask text this milestone specifies is what a future comms milestone will relay to the board when unparked

## Confer refinements (binding — confer 2026-07-02-1359)
- The approval re-check runs at BOOT (step 8) and at every MATERIAL TRANSITION — the ≥10-min
  safety fold and the PR gate. Failed re-check ⇒ `waiting_for_human` + `blocked_on approval:<id>`.
  State explicitly: "a mid-flight spec edit stops the Peasant at its NEXT material transition,
  not instantly."
- Fail-closed: when `workflow.ready_gate` is non-empty, an agent file lacking `approval` metadata
  is UNMET approval (covers stale paste-blocks, hand-written agent files, pre-gate seeds). Gate
  `[]`/absent ⇒ today's behavior exactly.
- Effective required tiers at any check = stamped `approval.required` ∪ record `escalated` — the
  SAME set at bootstrap, boot, fold and wave gate.
- Dispatch/resume briefs MUST carry `spec_path` + the planning index path; boot step 8 has the
  Peasant read its milestone doc (incl. `cites:`) before first code.
