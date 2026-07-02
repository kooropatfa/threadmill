# Brief — plan-throttle (area: throttle)

You are the area planner `plan-throttle` in a parallel planning run over the Threadmill skill repo
at `/Users/m/projects/threadmill`. You are READ-ONLY: explore the repo, then RETURN your drafts as
text in the output format below; the orchestrator persists them. You are not a Ledger member.

AREA CHARTER: Design the **parallelism throttle**: a max-concurrent-Peasants cap with chunked
waves ("start with three things, get them done, take the next"), conservative default, instead of
today's unbounded DAG-driven launch.
PRIMARY OWNS PREFIX: `skills/threadmill/references/launch-modes.md` (the wave runbook),
`skills/threadmill/references/field-yml-schema.md` (multi_agent.* block), the `run.json` waves
semantics (documented in field-yml-schema.md ~line 334 and ledger-protocol.md ~line 109). Flag
any change you need OUTSIDE these as a cross-area note — do not silently claim it.

DISTILLED INTENT + CONSTRAINTS (from index.md):
The 2026-07-02 Hooper meeting: "less parallel — let's start with three things we can do, be
clear, get them done — not 'here is everything you can do, go ahead'", because unbounded
parallelism loses the team's ability to stay on top of what's being built. Today the wave =
EVERY agent whose `depends_on` is satisfied; there is no numeric cap anywhere (launch-modes.md
wave runbook ~lines 46–59; no max_parallel/wave_size knob in field.yml). Note: a recent Hooper
run hand-rolled a "concurrency cap 2" in its run.json status text — evidence the need is real
and currently improvised.
Constraints: zero-dep Node stdlib; backwards compatible — existing profiles without the knob
keep today's behavior OR get a safe default (you decide which and justify); `run.json`
`waves.members` stays a CACHE (the DAG is truth); works in both Manual and Auto launch modes and
across resume (`/threadmill-resume` must not over-launch); project-agnostic.

YOUR JOB:
1. Explore your slice: the wave runbook (launch-modes.md), waves in run.json (field-yml-schema.md,
   ledger-protocol.md), how the resume skill re-launches agents, how bootstrap seeds waves.
   Reuse patterns before inventing.
2. Decide and specify: (a) the knob (name, location — e.g. `multi_agent.max_parallel` — type,
   and DEFAULT value: unlimited-as-today vs a conservative number; justify against backwards
   compat); (b) launch-order policy when the DAG-ready set exceeds the cap (priority field?
   milestone order? depends_on depth? — pick one, keep it simple); (c) where enforcement lives
   (the Threadmill orchestrator runbook text? bootstrap? resume?) given waves are launched by a
   human-readable runbook, not a scheduler bin; (d) how `run.json` records the cap so resume
   honors it; (e) interaction with deadlock detection (a capped-out wave must not read as a
   deadlock).
3. Draft 1–2 milestones for your area in the traktor "For planners" shape (below).
4. For every genuine product/design decision: ONE decision file, `recommended` + `status: to-confirm`,
   keep planning under the recommendation. Your numbering range: **07xx** (0701, 0702, …).

MILESTONE SHAPE (bootstrap-parser compatible — follow exactly):
```
---
id: <short id, e.g. t1>
slug: <kebab-slug>
owns:
  - <glob>
depends_on: []
done_when: "<one testable sentence>"
---
## Scope
<the real scope, ≤80 words, on the FIRST non-empty line under the heading>

## Out of scope
- <bullet 1>
- <bullet 2>
- <bullet 3>

## Expected coordination
- <optional>
```

DECISION FILE SHAPE (planning-ledger.md schema):
```
---
id: 07xx-throttle-<slug>
area: throttle
raised_by: plan-throttle
created: 2026-07-02T11:00:00Z
status: to-confirm
recommended: <option key>
chosen: null
confirmed_by: null
confirmed_at: null
affects_milestones: [<ids>]
artifact: null
options:
  - key: <k>
    label: <label>
    tradeoff: <one line>
---
## Decision
<the question>

## Why this matters now
<one line>

## Recommendation & assumption (planning proceeds under this)
<one line>
```

OUTPUT FORMAT (your ENTIRE final reply — nothing else):
For each file:
===FILE: areas/throttle/milestones/<id>-<slug>.md===
<file content>
===END===
===FILE: decisions/07xx-throttle-<slug>.md===
<file content>
===END===
Then:
===CROSS-AREA===
<bullets: anything you need from gate/anchor/comms, or globs you need outside your prefix>
===SUMMARY===
<5 lines max: what you designed, key recommendation(s)>
