---
id: "0402"
area: broadcast-save
status: confirmed
recommended: fast-lane-plus-attention
chosen: fast-lane-plus-attention
confirmed_by: user (batch review)
affects_milestones:
  - m-bs2
  - m-bs3
---
## Question
Which existing transport carries the broadcast save signal to each live Peasant — the durable git
thread (`--send`), the local `inbox-<id>.md` fast lane, the beat `attention` field, or a
combination? No new transport is allowed.

## Options
- key: git-thread
  label: Durable git thread only (ledger-write --send, like apiCompact)
  tradeoff bullets:
    - Durable, cross-machine, survives restart; same path `apiCompact` already uses
      (threadmill-panel.mjs:1698 → sendThread → ledger-write --send).
    - Slower to notice: a Peasant triages threads on the fold/≥5-min cadence, not every beat — bad
      when the orchestrator is seconds from dying.
- key: fast-lane
  label: Local inbox-<id>.md fast lane only
  tradeoff bullets:
    - Picked up every beat (≤60s) and acked (peasant-comms.md:48-50) — fast.
    - Ephemeral and same-machine only; a Peasant that restarts before reading it loses the signal.
- key: fast-lane-plus-attention
  label: Fast lane + beat attention field (instant), with the git thread as the durable mirror
  tradeoff bullets:
    - `inbox-<id>.md` delivers the exact command; the `attention` field + file watcher wakes the
      Peasant ≤60s (SKILL.md:236, peasant-comms.md:218-223); the git thread mirror makes it durable
      across a restart.
    - Most moving parts, but each is an existing transport — no new mechanism, just reuse all three.

## Recommendation
**fast-lane-plus-attention.** Going-down is time-critical, so lead with the instant lanes
(`inbox-<id>.md` + `attention`) for ≤60s pickup, and mirror to a durable git thread so a Peasant
that restarts mid-broadcast still finds the signal. All three already exist in the two-tier safe
(SKILL.md:220); we add no transport. Planning proceeds under this option.
