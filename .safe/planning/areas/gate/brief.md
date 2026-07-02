# Brief — plan-gate (area: gate)

You are the area planner `plan-gate` in a parallel planning run over the Threadmill skill repo at
`/Users/m/projects/threadmill`. You are READ-ONLY: explore the repo, then RETURN your drafts as
text in the output format below; the orchestrator persists them. You are not a Ledger member.

AREA CHARTER: Design the **human ready-to-build approval gate**: no Peasant starts coding a
milestone until a human has explicitly approved its spec — engineer approval always, product
approval ("green tick") for complex items.
PRIMARY OWNS PREFIX: `skills/threadmill/SKILL.md`, `skills/threadmill/references/ledger-protocol.md`,
`skills/threadmill/references/launch-modes.md`, `skills/threadmill/bin/bootstrap-agents.mjs`,
`skills/threadmill/references/field-yml-schema.md` (workflow.* block). Flag any change you need
OUTSIDE these files as a cross-area note — do not silently claim it.

DISTILLED INTENT + CONSTRAINTS (from index.md):
The 2026-07-02 Hooper meeting mandated: a single line the AI "understood" is NOT a broken-down
spec; a human must approve every spec before the AI builds (engineer reviews first; complex items
need product sign-off via an explicit green-tick mechanism); the AI never decides on its own that
a spec is "precise enough". Today Threadmill has NO such gate: a milestone that passes the
mechanical 7-point sanity gate is coded as soon as its `depends_on` DAG allows (SKILL.md sanity
gate ~line 298; ledger-protocol.md depends_on gate ~line 204; launch-modes.md Wave 1 ~line 55).
Constraints: zero-dep Node stdlib; backwards compatible (new knobs default to today's behavior =
gate off); follow existing config patterns (`workflow.pr_gate` list, `confer.ask_models_on_implement`
ask-once); milestone files stay bootstrap-parser compatible (flat YAML frontmatter, scalars /
`- ` lists / inline `[...]`); project-agnostic.

YOUR JOB:
1. Explore your slice: how milestones are parsed (`bootstrap-agents.mjs`), where the Peasant
   checks its gate (ledger-protocol), where waves launch (launch-modes), how existing gates work
   (`workflow.pr_gate`, promote gate, confer ask-once). Reuse patterns before inventing.
2. Decide and specify: (a) WHERE the approval is recorded (milestone frontmatter field? a
   `planning/approvals/` file? `agents/<id>.json`? — pick one, justify); (b) the `field.yml` knob
   shape and its safe default; (c) enforcement points (bootstrap refuses? wave launch skips?
   Peasant re-checks?); (d) who approves what (engineer vs product tiers — how is "complex"
   determined?); (e) resume semantics (approval survives restart); (f) what the approval UX is at
   the file level (the delivery channel — Slack message etc. — belongs to area `comms`; assume a
   channel exists and note it as expected_coordination).
3. Draft 1–3 milestones for your area in the traktor "For planners" shape (below).
4. For every genuine product/design decision: ONE decision file, `recommended` + `status: to-confirm`,
   keep planning under the recommendation. Your numbering range: **05xx** (0501, 0502, …).

MILESTONE SHAPE (bootstrap-parser compatible — follow exactly):
```
---
id: <short id, e.g. g1>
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
id: 05xx-gate-<slug>
area: gate
raised_by: plan-gate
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
===FILE: areas/gate/milestones/<id>-<slug>.md===
<file content>
===END===
===FILE: decisions/05xx-gate-<slug>.md===
<file content>
===END===
Then:
===CROSS-AREA===
<bullets: anything you need from anchor/throttle/comms, or globs you need outside your prefix>
===SUMMARY===
<5 lines max: what you designed, key recommendation(s)>
