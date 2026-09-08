---
id: 1902-workflow-contract-record-location-key-name-and-shape
area: workflow-contract
raised_by: plan-workflow-contract
created: 2026-09-09T00:00:00Z
status: to-confirm
recommended: safe-dir-and-safe-branch-under-safe
affects_milestones: [wc2]
artifact: areas/workflow-contract/artifacts/config-schema-surface-inventory.md
options:
  - key: safe-dir-and-safe-branch-under-safe
    label: "Two keys under the existing `safe:` block — `safe.dir` (enum `.safe|.ledger|.agents-hub`, default `.safe`) and `safe.branch` (string, default `safe`)"
    tradeoff: "`safe:` already exists in `field.yml` and in `references/field-yml-schema.md:158` (`safe.push`), and the record dir and the coordination branch are the same subject as the push mirror. Two separate scalars keep #41's `SAFE_BRANCH` env tier a straight override of one key instead of a sub-field of a compound. Cost: `safe.*` is registered in NEITHER config schema today, so these become the first two — which is work this milestone is already doing. Recommended."
  - key: nested-record-block
    label: "A new top-level `record:` block with `record.dir` / `record.branch`"
    tradeoff: "Names the concept after what it is rather than after the tool. But it splits one subject across two top-level blocks (`safe.push` mirrors the record that `record.dir` names) and adds a group to two schema surfaces that already disagree about group naming. Rejected on cohesion."
  - key: single-compound-key
    label: "One key, `safe.record: {dir: .safe, branch: safe}`"
    tradeoff: "One knob to register instead of two. But both config bins parse only a shallow YAML subset — inline maps are readable, yet `--set safe.record.dir` would have to rewrite inside a flow map, which is precisely the surgical-edit case `field-config.mjs`'s header excludes. It would also render as one opaque text field in the panel. Rejected on tooling fit."
---
## Decision
`plan-record-location` needs a declared `field.yml` key for the record location and the coordination
branch (audit §7.4, #42's third proposal, #41's `SAFE_BRANCH` as its env tier). The schema doc and
both config bins are **this area's** files, so this area lands the key. What is it called and shaped?

## Why this matters now
`wc2` registers it in four places at once (`references/field-yml-schema.md`, `field.yml.example`,
`bin/field-config.mjs`, `bin/panel-config.mjs`) and `plan-record-location` writes the resolver that
reads it. A name invented independently on each side is the drift this run exists to repair.

## Recommendation & assumption (planning proceeds under this)
`safe-dir-and-safe-branch-under-safe` — `safe.dir` and `safe.branch`. Threaded to
`plan-record-location`; if it answers with a different spelling before `wc2` executes, the thread wins
over this recommendation and only `wc2`'s registration lines change.

Two constraints `wc2` carries regardless of the name chosen, both locked by the confer:

- **The declaration is canonical for the repo; env/CLI sits ABOVE it** so emergency recovery and
  hermetic tests have a legal path. `SAFE_BRANCH` survives as the env tier for `safe.branch`. The
  precedence order is asserted by a gate, not merely described — the gate lives with the resolver
  (`plan-record-location`), the documented order lives in the schema doc (`wc2`).
- **Registered in BOTH config bins with matching type/default/enum.** Registering in one is exactly
  audit §3.7's defect; and `safe.push` is already documented and live while absent from both
  (artifact §3), so this is the block where the habit gets broken rather than continued.
