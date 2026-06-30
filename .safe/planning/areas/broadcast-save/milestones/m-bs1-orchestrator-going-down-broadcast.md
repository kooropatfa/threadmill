---
id: m-bs1
slug: orchestrator-going-down-broadcast
depends_on: []
owns:
  - skills/threadmill/SKILL.md
  - skills/threadmill/references/peasant-comms.md
---
## Scope
Add a SKILL.md instruction: when the orchestrator is going down — it runs save→clear→resume, sees an incoming usage-limit / re-login, or is told to manually — it FIRST enumerates every live Peasant, broadcasts the save signal to each, and waits per the chosen ack policy for each Peasant's durable handoff before it clears its own context. Reuses the existing fold/beat and messaging fast lane; introduces no new transport. Generalizes "panel baton at 75%/95%" into "orchestrator going down → tell all live Peasants to save first."

## Done when
SKILL.md (and its peasant-comms reference) instruct the orchestrator, on any going-down trigger, to enumerate live Peasants, broadcast the save signal, and gate its own clear on their handoffs per the ack policy — verifiable by reading the new section end-to-end and the selftest staying green.

## Out of scope
- The wire-level delivery mechanism and the Peasant-side receive→run-/t-save behavior (m-bs2 owns it).
- The panel save-baton code change that makes the baton broadcast (m-bs3 owns it).
- Any change to the per-agent /t-save move itself (threadmill-save skill) — this only triggers it.
- Defining what counts as "live", the block-vs-fire policy, the channel, or the no-ack fallback as prose decisions — those are decision files; this milestone consumes whichever option is chosen.
- Ephemeral in-session subagents (their work returns via the parent's commits; they are never broadcast to).

## Expected coordination
This milestone edits `skills/threadmill/SKILL.md`, which the `skill-fixes` area also edits (its B2 receiving-code-review and B3 finisher-gate milestones). The same file is touched at execution time — these milestones must be sequenced (a `depends_on` chain or a single shared owner) so the two SKILL.md edits do not collide. Surface this seam to the synthesis step; do NOT assume independent parallel edits.
Consumes decisions 0401 (block-vs-fire), 0403 (what is a live Peasant), 0404 (no-ack fallback). Pairs with m-bs2 for the delivery half.
