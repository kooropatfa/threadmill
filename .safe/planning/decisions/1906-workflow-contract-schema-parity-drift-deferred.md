---
id: 1906-workflow-contract-schema-parity-drift-deferred
area: workflow-contract
raised_by: plan-workflow-contract
created: 2026-09-09T00:00:00Z
status: confirmed
recommended: defer
chosen: defer
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
affects_milestones: [wc2]
artifact: areas/workflow-contract/artifacts/config-schema-surface-inventory.md
options:
  - key: defer
    label: "Backlog it. This run only forbids making it worse: every knob this area lands goes into BOTH surfaces with matching type/default/enum."
    tradeoff: "Out-of-doc work is never a silent milestone, and reconciling 12 missing knobs plus two incompatible group-naming conventions across two hand-rolled YAML parsers is a refactor with its own test story — during a repair run whose whole point is that unowned drift got merged. Deferring records it as known instead of discovering it again. Recommended."
  - key: fix-parity-now
    label: "Register the 12 missing knobs, reconcile group names, add a parity gate, all inside wc2"
    tradeoff: "Ends the drift while an agent already has both files open, and the parity gate would have prevented §3.7 outright. But it triples wc2's blast radius (the panel's Config UI groups its controls by `group`, so renaming groups is a UI change nobody planned), and `panel-config.mjs --selftest` pins its knob count to a 52-55 window that 12 additions blow through."
  - key: parity-gate-only
    label: "Add only the gate — assert both schemas expose the same path set — and let it fail until someone fixes it"
    tradeoff: "Cheapest way to make the drift loud, and it is the shape this run keeps choosing (a gate over a note). But a gate that is red on landing is a broken gate: it would turn `field.yml`'s own test command red on day one and teach the next agent to ignore it. Viable only paired with fix-parity-now."
---
## Decision
`bin/field-config.mjs --schema` and `bin/panel-config.mjs --schema` are both described in their own
headers as the source of truth the Control Panel renders from, and they **disagree**: 60 knobs versus
54; 9 paths only in the first; 3 only in the second; five group names spelled dottedly in one and flatly
in the other; `project.stack.test` defaulting to `""` in one and `null` in the other; and **no `safe.*`
knob in either**, though `safe.push` is documented at `field-yml-schema.md:158` and set in this repo's
own `field.yml:43`. Nothing gates any of it. Fix now or backlog?

## Why this matters now
This is audit §3.7's defect — a knob live in prose and in a real profile but absent from the schema —
already present a dozen times over, independent of #38. It is not traceable to any § of the anchor as
work to *do*, so per the anchored-plan rule it is raised once and deferred rather than planned.

## Recommendation & assumption (planning proceeds under this)
`defer`, to the backlog (`references/backlog.md` is the repo's own home for this). Planning continues
under one binding constraint that costs nothing:

> **`wc2` registers every knob it lands in BOTH config surfaces, with matching type, default and
> enum.** `workflow.commit_granularity` and the record-location keys from decision 1902 are added twice,
> deliberately, and `wc2`'s `done_when` reads both `--schema` outputs rather than one.

Also recorded for whoever picks the backlog item up: `panel-config.mjs --selftest` asserts
`knobs.length` is within `52..55` (54 today, so exactly one addition is free and two are not) and
`basic count === 18` exactly — so `commit_granularity` must **not** be added to that bin's `BASIC` set,
and any larger parity fix has to widen both assertions in the same commit.
