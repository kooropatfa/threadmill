# Why liveness is never judged on one clock

**Rules** (`skills/threadmill/SKILL.md` → Monitoring and Deadlock; full text in
`skills/threadmill/references/phases.md` → Three status clocks; `references/peasant-comms.md`):

- beats come from the agent's own loop, never from a detached toucher;
- the git tier is written at material transitions plus a ≥10-minute safety fold, never on a minute
  cadence;
- a stale beat beside a fresh commit is never dead;
- lock-holder death needs **death evidence (liveness + commit + beacon)** plus a grace deadline.

## A detached toucher hides every hang

A background `while sleep; do touch <beat>; done` keeps the beat file fresh while the agent's loop
is wedged. The monitor then sees a healthy agent that is in fact stuck. Only a beat appended by the
loop itself proves that the loop is turning.

## Minute-cadence record commits are spam

Folding the beacon into the git tier every minute was tried in the field and produced a commit
stream on the coordination branch that nobody could read. The minute-grade view moved to the
off-git beat tier. The git tier keeps material transitions and a ≥10-minute safety fold.

## The under-beating in-session member

A Peasant dispatched as an in-session agent has no implicit pulse: `safe-run.mjs` beats only around
the commands it wraps. Such members often stopped beating while still committing, and the beat clock
alone painted them red. Branch-commit recency became the second liveness input: a stale beat over a
fresh commit is nudge-shaped, never restart-shaped. On a harness with native completion
notifications, those notifications now carry in-session liveness, and beats remain for Manual mode
and the cross-session view (RFC `docs/rfcs/2026-11-02-native-alignment.md`, native-first Auto mode).

## "Three clocks" meant two different things

The skill used "three clocks" for liveness / beacon / attention (what each signal is for) and also
for liveness / commit / beacon (what proves a lock holder dead). The second set is now called
**death evidence** so the two cannot be confused.

## Context fill: unknown is not zero (decision 1404)

A beat with no fill signal used to append `{context_fill: 0, estimated: true}`. Every consumer
discards an estimated zero, so the row bought no information and cost a Node startup per beat plus
an unpruned file. A beat with no signal now appends nothing. No current harness exports the
environment figure the automatic tier reads (audit `docs/audits/2026-11-02-native-alignment/02-portability.md`,
row 13), so the explicit `panel-metrics.mjs --report --fill` is the whole alerting surface.
