# Artifact — orchestrator → Peasants broadcast-save handshake (sequence sketch)

Non-binding sketch for the broadcast-save area. Ids/timeouts illustrate the decisions; the
milestones own the real wording. Under decisions 0401 bounded-block, 0402 fast-lane+attention(+git
mirror), 0403 beat-fresh-and-not-terminal, 0404 record-and-flag-for-resume.

## Trigger (m-bs1)
Orchestrator going down — one of:
- save→/clear→resume on itself (`/threadmill-scr`),
- incoming usage-limit / re-login,
- explicit manual "shed context now",
- (panel) human hits the broadcast-save action (m-bs3).

## Sequence

```
ORCHESTRATOR                          live Peasants P1..Pn            safe (two tiers)
     |                                                                     |
 (1) enumerate live Peasants ----------------------------------- read run.json + beat tails
     |   (0403: beat-fresh under T_liveness AND status not terminal,      |
     |    excluding ephemeral subagents)                                  |
     |                                                                     |
 (2) broadcast save signal (m-bs2, 0402):                                  |
     |   for each id:                                                      |
     |     - write inbox-<id>.md  (fast lane, ≤60s pickup) ------------->  P_i inbox
     |     - set beat attention   (file watcher wakes P_i ≤60s)            |
     |     - mirror to git thread (--send, durable across restart) ----->  threads/
     |                                                                     |
 (3) bounded wait (0401): one beat window (~60-90s) for acks               |
     |                                          P_i, at next clean boundary:|
     |                                            run /threadmill-scr       |
     |                                            (save handoff -> safe) -> docs/handoffs + agents/<id>.json
     |                                            ack on its inbox/thread <-|
     |  <----------------- ack (P_i saved) ------                          |
     |                                                                     |
 (4) window elapsed:                                                       |
     |   - all acked  -> proceed to clear own context                      |
     |   - some unacked (0404): record unacked ids + escalate ---------->  safe (escalation/attention)
     |                          then proceed to clear anyway               |
     |                                                                     |
 (5) orchestrator clears / dies                                            |
     |                                                                     |
 ... later: /threadmill-resume reads the safe, re-issues save to any       |
     recorded-unacked Peasant (or resumes it from last durable state)      |
```

## Notes
- No new transport: steps (2) reuse `inbox-<id>.md`, the beat `attention` field, and
  `ledger-write --send` (the same `sendThread` path `apiCompact` uses today,
  threadmill-panel.mjs:1698).
- The per-Peasant save move in (3) is the unchanged `threadmill-save` skill; broadcast only triggers
  it across the fleet instead of one id.
- The panel broadcast action (m-bs3) enters at the same trigger point as (1)-(2), reusing the m-bs2
  delivery for all live ids instead of the single-id 75%/95% baton (panel-metrics.mjs:3-4).
