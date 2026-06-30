---
id: m-bs2
slug: signal-delivery-and-peasant-receive
depends_on:
  - m-bs1
owns:
  - skills/threadmill/bin/ledger-write.mjs
  - skills/threadmill/references/ledger-protocol.md
  - skills/threadmill/references/peasant-comms.md
---
## Scope
Wire the wire-level half of broadcast-save: a one-shot way for the orchestrator to fan the save
signal to N live Peasants over the EXISTING transports (durable git thread `--send`, local
`inbox-<id>.md` fast lane, beat `attention` field) — no new transport — and the Peasant-side
contract that on receiving a `save` topic it runs `/threadmill-scr` at its next clean boundary and
ACKs back. Reuses `apiCompact`'s `sendThread(repo,id,"compact",…)` path (threadmill-panel.mjs:1698)
generalized from one id to a list per decision 0402.

## Done when
The orchestrator can deliver the save signal to a supplied list of Peasant ids over the chosen
channel(s) and the protocol doc (ledger-protocol.md) states the Peasant receive rule (topic →
run `/threadmill-scr` at next clean boundary → ack), verifiable by a selftest that sends to two ids
and observes both inboxes/threads carry the signal and both acks land.

## Out of scope
- The orchestrator's own going-down enumeration + clear-gating prose (m-bs1 owns it).
- The panel save-baton UI/`apiCompact` broadcast-button change (m-bs3 owns it).
- The body of the `/threadmill-scr` save move itself (the `threadmill-save` skill — unchanged).
- Inventing a new socket/queue/daemon — broadcast MUST ride `--send` / `inbox-<id>.md` / the beat
  `attention` field already in the two-tier safe.
- The ack-timeout/no-ack escalation POLICY as prose — that is decision 0404; this consumes it.

## Expected coordination
Consumes decisions 0402 (delivery channel), 0403 (live-Peasant definition), 0404 (no-ack fallback);
pairs with m-bs1 (which calls this delivery from the orchestrator's going-down path) — hence
`depends_on: m-bs1`. Edits `peasant-comms.md`, also touched by m-bs1; same owner/area keeps them
sequenced. Does NOT touch `skills/threadmill/SKILL.md` (m-bs1 / skill-fixes own that file).
