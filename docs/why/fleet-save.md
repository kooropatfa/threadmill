# Why the going-down Threadmill waits a bounded time, then clears anyway

**Rule** (`skills/threadmill/SKILL.md` → Going down; full text in
`skills/threadmill/references/phases.md` → Going down — broadcast-save the fleet, and
`references/safe-protocol.md` → Broadcast-save): before the Threadmill clears its own context it fans
a save signal to every live Peasant, waits one beat window for acks, and on timeout records the miss
and clears regardless.

## Decision trail

| Decision | What it settled |
|---|---|
| 0401 | The wait is **bounded** to one beat window (about 60-90 s). The orchestrator is going down because it is already constrained (context full, usage limit), so one wedged Peasant must never hang it. |
| 0402 | *Fast-lane-plus-attention*: the wire (`safe-write.mjs --broadcast-save`, feature f8) fans over a durable git `save` thread, the local `inbox-<id>.md` fast lane and the file-watcher wake. The fast lane is best effort; the thread is the durable mirror. |
| 0403 | "Live" means beat-fresh **and** a non-terminal status, excluding ephemeral in-session subagents. |
| 0404 | No ack → update the broadcast record (`timed-out`, `unacked`), write a `human-escalations/` entry, clear anyway; the next `/threadmill-resume` re-issues the save to the unacked Peasants from the newest record. |

The panel's fleet baton (feature f2) triggers the same fan from the UI.
