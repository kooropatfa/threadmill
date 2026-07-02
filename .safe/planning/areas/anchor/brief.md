# Brief — plan-anchor (area: anchor)

You are the area planner `plan-anchor` in a parallel planning run over the Threadmill skill repo
at `/Users/m/projects/threadmill`. You are READ-ONLY: explore the repo, then RETURN your drafts as
text in the output format below; the orchestrator persists them. You are not a Ledger member.

AREA CHARTER: Design **source-of-truth anchoring + citation discipline**: every Threadmill
run/plan binds to a named source-of-truth document; milestones cite the section they implement;
work not in the source doc is queued as a decision/backlog item, never silently built; claims
about a spec carry citations ("no I guess").
PRIMARY OWNS PREFIX: `skills/threadmill-parallel-planning/**` (SKILL.md +
references/planning-ledger.md), the "For planners" milestone-contract section of
`skills/threadmill/SKILL.md`, `skills/threadmill/references/field-yml-schema.md` (project.*
block). Flag any change you need OUTSIDE these as a cross-area note — do not silently claim it.

DISTILLED INTENT + CONSTRAINTS (from index.md):
The 2026-07-02 Hooper meeting: the sprint document is the single source of truth; the wider
user-stories doc is directional inspiration only — building from it caused scope creep ("more
features than ordered", "unleash the horses"); Jonathan banned "I guess" — claims about what a
spec contains must be verified knowledge. Today Threadmill's planning intake (pp SKILL.md P1)
records a distilled intent but has NO concept of a bound source document, milestones carry no
provenance, and nothing stops a plan from folding in out-of-doc "future-proofing" stories.
Constraints: zero-dep Node stdlib; backwards compatible (runs without a source doc keep working);
bootstrap-parser compatibility for any new milestone frontmatter field (flat YAML: scalars,
`- ` lists, inline `[...]`); follow existing config patterns; project-agnostic (the doc is a
field.yml/run VALUE — URL, file path, or Notion link — never hardcoded).

YOUR JOB:
1. Explore your slice: pp SKILL.md phases (intake P1, briefs P2, decision queue P4, synthesis P6
   sanity gate), the "For planners" milestone contract + 7-point sanity gate in threadmill
   SKILL.md, how `bootstrap-agents.mjs` parses frontmatter (what new fields survive), field.yml
   project.* schema. Reuse patterns before inventing.
2. Decide and specify: (a) WHERE the source-of-truth binding lives (field.yml `project.source_of_truth`?
   per-run in `run.json`? per-plan in `planning/index.md` frontmatter? — pick, justify; note a
   sprint doc changes per sprint while field.yml is long-lived); (b) a milestone `source:`/`cites:`
   frontmatter field (shape, is it required, what happens when absent); (c) the out-of-doc rule
   (planner finds valuable work not in the source doc → decision file / backlog, with what
   wording in the contract); (d) the "no I guess" rule as a testable planning-contract clause
   (e.g. sanity-gate point: every milestone's scope traceable to a cited section); (e) how the
   sanity gate extends (new point vs new gate).
3. Draft 1–3 milestones for your area in the traktor "For planners" shape (below).
4. For every genuine product/design decision: ONE decision file, `recommended` + `status: to-confirm`,
   keep planning under the recommendation. Your numbering range: **06xx** (0601, 0602, …).

MILESTONE SHAPE (bootstrap-parser compatible — follow exactly):
```
---
id: <short id, e.g. a1>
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
id: 06xx-anchor-<slug>
area: anchor
raised_by: plan-anchor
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
===FILE: areas/anchor/milestones/<id>-<slug>.md===
<file content>
===END===
===FILE: decisions/06xx-anchor-<slug>.md===
<file content>
===END===
Then:
===CROSS-AREA===
<bullets: anything you need from gate/throttle/comms, or globs you need outside your prefix>
===SUMMARY===
<5 lines max: what you designed, key recommendation(s)>
