---
id: 0701-throttle-default-policy
area: throttle
raised_by: plan-throttle
created: 2026-07-02T11:00:00Z
status: rejected
recommended: ask-once-3
chosen: null
confirmed_by: null
confirmed_at: null
affects_milestones: [th1, th2]
artifact: null
options:
  - key: ask-once-3
    label: Absent knob → ask once at wave 0 (recommend 3), persist the answer to field.yml; fresh profiles seed 3
    tradeoff: One extra wave-0 question per legacy project; no silent behavior change; exact precedent in brain.choice and the per-run launch-mode ask
  - key: silent-3
    label: Absent knob → cap 3 silently
    tradeoff: Zero questions and the meeting intent lands everywhere, but silently changes every existing profile's behavior — violates the run's "new knobs default to today's behavior" constraint
  - key: silent-unlimited
    label: Absent knob → unlimited (today's behavior), knob purely opt-in
    tradeoff: Purest backwards compat, but the meeting's named failure mode stays the default on every existing project
---
## Decision
What does `multi_agent.max_parallel` do when a field.yml has no such key — stay unlimited (today), apply a silent conservative cap, or ask once and persist?

## Why this matters now
The 2026-07-02 meeting made "less parallel — start with three things, get them done" a working agreement; the default decides whether existing projects actually feel it or must each rediscover the knob.

## Recommendation & assumption (planning proceeds under this)
ask-once-3: absent → the Threadmill asks once at wave 0 recommending 3 and persists it (the field.yml "delete a field to force a re-ask" / brain.choice pattern); fresh profiles seed `max_parallel: 3`; an explicit `0` opts back into unlimited; an in-flight run.json without `waves.max_parallel` resumes unlimited (true back-compat for live runs).

## Outcome (batch review 2026-07-02)
REJECTED by marek — premise corrected: "less parallel" means fewer CONCURRENT THREADMILL RUNS
(a human practice, deliberately not configurable), not a per-run Peasant cap. No knob ships.
Milestones th1/th2 are cut from the final plan; one sentence lands in launch-modes.md instead
(via final milestone m4).
