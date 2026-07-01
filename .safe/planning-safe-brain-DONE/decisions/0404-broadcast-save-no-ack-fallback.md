---
id: "0404"
area: broadcast-save
status: confirmed
recommended: record-and-flag-for-resume
chosen: record-and-flag-for-resume
confirmed_by: user (batch review)
affects_milestones:
  - m-bs1
  - m-bs2
---
## Question
What happens to a live Peasant that does NOT ack the save signal within the bounded-block window
(decision 0401) before the orchestrator clears?

## Options
- key: silent-continue
  label: Just continue; ignore the miss
  tradeoff bullets:
    - Simplest.
    - The Peasant may die with unsaved context and nobody knows — silent data loss, the exact
      failure broadcast-save exists to prevent.
- key: block-anyway
  label: Keep blocking until it acks
  tradeoff bullets:
    - No loss if the Peasant eventually acks.
    - Re-introduces the unbounded-hang risk 0401 rejected; the going-down orchestrator can't afford it.
- key: record-and-flag-for-resume
  label: Record the unacked ids + escalate, so /threadmill-resume re-issues the save on revival
  tradeoff bullets:
    - Orchestrator proceeds (honors 0401) but writes the unacked set to the safe and raises an
      attention/escalation so it is visible.
    - On the next `/threadmill-resume`, those Peasants are re-sent the save signal (or resumed from
      their last durable state) — best-effort durability without blocking.
    - A little more bookkeeping; reuses the escalation + resume paths that already exist.

## Recommendation
**record-and-flag-for-resume.** Never silently lose context and never hang. Record unacked ids to
the safe and escalate; `/threadmill-resume` re-issues the save (or resumes them) on revival. This
closes the loss window 0401's timeout opens, using existing escalation/resume machinery. Planning
proceeds under this option.
