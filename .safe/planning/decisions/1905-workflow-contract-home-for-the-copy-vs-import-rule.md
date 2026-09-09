---
id: 1905-workflow-contract-home-for-the-copy-vs-import-rule
area: workflow-contract
raised_by: plan-workflow-contract
created: 2026-09-09T00:00:00Z
status: confirmed
recommended: new-bin-architecture-reference
chosen: new-bin-architecture-reference
confirmed_by: user (batch review 2026-09-09, by recommendation)
confirmed_at: 2026-09-09T00:00:00Z
affects_milestones: [wc3]
artifact: areas/workflow-contract/artifacts/bin-copy-vs-import-inventory.md
options:
  - key: new-bin-architecture-reference
    label: "A new `skills/threadmill/references/bin-architecture.md` carrying the rule, the operational definition of side-effect-free, and the copy inventory it holds accountable"
    tradeoff: "No existing reference covers bin architecture — the ten current ones are protocol, dispatch, comms, handoffs, config, confer, remediation, adapters, backlog, cli-mapping. A rule with an inventory attached needs a section, not a bullet. Precedent for a doc without a SKILL.md pointer exists (backlog.md, cli-handoff-mapping.md and confer-protocol.md are linked from nowhere in SKILL.md), so the missing pointer is normal rather than a hole — and the rule's real teeth are the gate plus the threads to plan-record-location, who writes the lib. Recommended."
  - key: section-in-safe-protocol
    label: "Append a section to `references/safe-protocol.md`, next to its `## Bootstrap (bin/bootstrap-agents.mjs)` section"
    tradeoff: "Lands in the document SKILL.md points at 12 times and which already discusses a bin. But safe-protocol.md is 57 KB of coordination protocol — tiers, threads, locks, deadlock, end-of-run — and a build-time architecture rule buried at the end of it is discoverable only by grep. It is also not this area's file, so it would cross an area boundary to reach a worse location."
  - key: hard-rule-bullet-in-skill-only
    label: "One bullet in `SKILL.md` → 'Hard rules', no reference doc"
    tradeoff: "Maximum visibility for one sentence, zero new files, and SKILL.md is this area's. But the rule needs the copy inventory attached to be actionable (four resolver copies, five beats-dir copies, each migrated or justified), and Hard rules is a list of one-line prohibitions, not a place for an accounting table. It would also put the rule in wc1's file, which is the union merge — mixing an authored policy into the run's most order-sensitive merge commit."
---
## Decision
Audit §7.7 owes a written copy-versus-import rule for bin helpers. The confer already settled the
rule's *content* (executable bins do not import other executable bins; they may import
side-effect-free `bin/lib` helpers). Where is it written?

## Why this matters now
`plan-record-location` builds the `bin/lib` resolver plus `safe-resolve.mjs` under this rule's licence,
and `plan-confer-adapter` is its main exhibit (#43's copy). Both need the rule to exist somewhere
citable before they write code, and this area cannot hand them a path that has not been chosen.

## Recommendation & assumption (planning proceeds under this)
`new-bin-architecture-reference`. `wc3` owns exactly one new file,
`skills/threadmill/references/bin-architecture.md`, and no existing document — which keeps it fully
disjoint from `wc1` (`SKILL.md`, `launch-modes.md`) and `wc2` (`field-yml-schema.md`), and lets it run
in wave 1 beside the union instead of queueing behind it.

Consequence accepted: **no `SKILL.md` cross-reference lands in this run.** If a reviewer wants one, it
is a one-line follow-up in `wc1`'s file and belongs to whoever owns `SKILL.md` after the union. The
rule's enforcement — an `rg`-shaped assertion that `bin/*.mjs` relative imports resolve only under
`./lib/` — goes into `safe-selftest.mjs` under `plan-confer-adapter`'s decision **1802**
(`per-area-scenario-blocks`, adopted here rather than re-raised), and is threaded to
`plan-record-location` because their lib extraction is the change it protects.
