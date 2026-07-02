---
id: 0802-comms-green-tick-return
area: comms
raised_by: plan-comms
created: 2026-07-02T11:00:00Z
status: to-confirm
recommended: reaction-or-reply
chosen: null
confirmed_by: null
confirmed_at: null
affects_milestones: [c3]
artifact: null
options:
  - key: reaction-or-reply
    label: ✅/👍 reaction on the ask comment OR an "approve <id>" reply
    tradeoff: One-tap from phone, readable with Issues-scope gh api (reactions endpoint); needs a poll loop and an identity read to name the approver.
  - key: approval-label
    label: Approver adds an approved:<id> label to the ticket
    tradeoff: Queryable in one call and audit-clean, but requires triage permission and is clunky from mobile.
  - key: terminal-only
    label: Approval typed to the Threadmill session only
    tradeoff: No external surface needed, but fails the meeting's "approval as a message — mark the green tick" requirement; kept only as the fallback when team: is absent.
---
## Decision
Through which channel does the human's green tick come BACK to Threadmill?

## Why this matters now
Gate's enforcement design needs to know what observable event constitutes "approved" before it can specify the record.

## Recommendation & assumption (planning proceeds under this)
reaction-or-reply: the ask comment is the anchor; a ✅/👍 reaction or an `approve <id>` reply on it is the tick, normalized into an event handed to gate.

## Status note (batch review 2026-07-02)
PARKED — user: "na razie pomiń" (skip the board for now). The whole comms transport package
(decisions 0801–0804, milestones c1–c3) waits until the team board exists (Jonathan, ~Monday).
Approval delivery falls back to the terminal until then. Resume = re-invoke /threadmill-pp
(planning resume keys off index.md).
