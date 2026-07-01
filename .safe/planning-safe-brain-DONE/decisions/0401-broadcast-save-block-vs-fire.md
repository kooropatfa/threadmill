---
id: "0401"
area: broadcast-save
status: confirmed
recommended: bounded-block
chosen: bounded-block
confirmed_by: user (batch review)
affects_milestones:
  - m-bs1
  - m-bs2
---
## Question
When the orchestrator is going down and broadcasts the save signal, does it BLOCK on every live
Peasant's ack before clearing its own context, or fire-and-continue?

## Options
- key: block
  label: Hard block on all acks
  tradeoff bullets:
    - Strongest guarantee: every Peasant has a durable handoff before the orchestrator dies.
    - Fragile: one wedged/dead Peasant that never acks hangs the orchestrator forever — exactly
      when it is already low on context or hitting a usage limit.
- key: fire
  label: Fire-and-continue (no wait)
  tradeoff bullets:
    - Orchestrator never blocks; cheapest path off the cliff.
    - A Peasant mid-step may die before it sees/acts on the signal — no guarantee it saved.
- key: bounded-block
  label: Bounded block with per-Peasant timeout, then continue + record
  tradeoff bullets:
    - Waits for acks but only up to a timeout (e.g. one beat window, ~60-90s), then proceeds.
    - Unacked Peasants are recorded for the no-ack fallback (decision 0404), not blocked on.
    - Slightly more logic than fire; the realistic middle that respects the going-down deadline.

## Recommendation
**bounded-block.** The orchestrator is going down precisely because it is constrained (usage limit
/ context full), so an unbounded block is self-defeating. Wait for acks within one beat window
(~60-90s), then clear regardless, handing any unacked ids to the 0404 fallback. Planning proceeds
under this option.
