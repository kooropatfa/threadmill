---
id: f8
slug: broadcast-wire
depends_on: []
owns:
  - skills/threadmill/bin/ledger-write.mjs
  - skills/threadmill/references/ledger-protocol.md
done_when: The orchestrator can fan the save signal to N live Peasants over the fast lane + attention field with a durable git-thread mirror, a Peasant receiving it runs its own save and acks, and unacked ids are recorded for /threadmill-resume to re-issue.
---
## Scope
Wire the wire-level half of broadcast-save (m-bs2). A one-shot way for the orchestrator to fan the save signal to every live Peasant (0403 beat-fresh-and-not-terminal) over the chosen transports — `inbox-<id>.md` fast lane + beat `attention` field for ≤60s pickup, with a durable git-thread mirror (0402 fast-lane-plus-attention). Generalize apiCompact's single-id `sendThread` to N ids. Define the Peasant receive→run-`/threadmill-scr`→ack contract, the bounded-block wait (0401), and recording unacked ids for resume re-issue (0404).

## Done when
The orchestrator fans the save signal to N live Peasants over fast-lane + attention + durable mirror, a receiving Peasant runs its save and acks, and unacked ids are recorded for resume to re-issue.

## Out of scope
- The SKILL.md going-down instruction that invokes this (f5).
- The panel fleet-baton UI trigger (f2).
- A new transport (forbidden — reuse existing three).
- Per-Peasant baton (kept by f2).

## Expected coordination
f5's going-down instruction calls this wire; f2's fleet baton triggers it. Area root (depends_on []). references/peasant-comms.md is owned by f5 — coordinate the receive-contract prose there via the f5 owner.
