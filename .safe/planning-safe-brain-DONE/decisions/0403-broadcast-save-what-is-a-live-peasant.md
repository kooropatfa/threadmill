---
id: "0403"
area: broadcast-save
status: confirmed
recommended: beat-fresh-and-not-terminal
chosen: beat-fresh-and-not-terminal
confirmed_by: user (batch review)
affects_milestones:
  - m-bs1
  - m-bs2
  - m-bs3
---
## Question
Which agents count as "live Peasants" — the set the orchestrator enumerates and broadcasts the save
signal to when it goes down?

## Options
- key: all-non-done
  label: Every agent in run.json whose status is not `done`
  tradeoff bullets:
    - Simple; one read of the safe.
    - Over-broad: signals presumed-dead agents (no recent beat), wasting the bounded-block window
      on acks that will never come.
- key: beat-fresh
  label: Agents with a fresh beat (tail/mtime under T_liveness)
  tradeoff bullets:
    - Matches the existing liveness clock (SKILL.md:234 — no beat ~10 min ⇒ presumed not-alive).
    - On its own would still target an agent that is `done`/`merged` but recently beat.
- key: beat-fresh-and-not-terminal
  label: Beat-fresh AND status not terminal (not done/merged/abandoned), excluding ephemeral subagents
  tradeoff bullets:
    - Targets exactly the agents that hold live, unsaved context worth shedding.
    - Excludes in-session subagents (their work returns via the parent's commits — m-bs1 out-of-scope).
    - Two cheap checks (beat freshness + status); reuses signals the monitor loop already computes.

## Recommendation
**beat-fresh-and-not-terminal.** Reuse the liveness clock (fresh beat under `T_liveness`) AND
exclude terminal statuses and ephemeral subagents, so the broadcast hits only agents with live
unsaved context. This keeps the bounded-block window (0401) focused on acks that can actually
arrive. Planning proceeds under this option.
