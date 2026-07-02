---
id: m1
slug: docs-contract
owns:
  - skills/threadmill/SKILL.md
  - skills/threadmill/references/field-yml-schema.md
depends_on: []
done_when: "grep shows workflow.ready_gate (default []), the approvals/<id>-<slug>.json record shape and project.source_of_truth in field-yml-schema.md, and SKILL.md's For-planners contract defines approval:, cites:, the out-of-doc must-NOT, the UNVERIFIED: clause and sanity-gate point 8 — with all existing example profiles still valid unchanged"
cites:
  - "decision:0501-gate-approval-record"
  - "decision:0502-gate-complexity-tiering"
  - "decision:0503-gate-spec-staleness"
  - "decision:0601-anchor-binding-location"
  - "decision:0602-anchor-cites-shape"
  - "decision:0603-anchor-out-of-doc-default"
  - "decision:0604-anchor-gate-extension"
  - "decision:0605-anchor-no-guess-enforcement"
---
## Scope
Document both contracts in the shared docs: field-yml-schema.md gains `workflow.ready_gate` (tier list `engineer|product`, default `[]` = off = today's behavior), the `.safe/approvals/<id>-<slug>.json` record shape (per-tier `{tier, by, at, via, spec_sha, note}` entries, sha256 spec binding, derived `status: pending|ready|stale`) and `project.source_of_truth: null`; SKILL.md's "For planners" contract gains optional `approval:` and `cites:` keys, the out-of-doc must-NOT rule, the `UNVERIFIED:` no-guess clause, sanity-gate point 8 (citation coverage when anchored), plus gate mentions in Regime 3 and the Phase overview.

## Out of scope
- Any `.mjs` bin change (m3 owns bootstrap + knob registries)
- Enforcement runbooks in ledger-protocol.md / launch-modes.md (m4)
- pp skill files (m2)
- Any behavior change for profiles lacking the new keys — absent `ready_gate`/`source_of_truth` must mean exactly today's behavior
- Board/Slack delivery of asks (comms — PARKED until the team board exists)

## Expected coordination
- Freezes the field names (`ready_gate`, approvals record fields, `approval:`, `cites:`, `source_of_truth`) that m2, m3 and m4 consume — land m1 first (m3/m4 depend on it; m2 relies on the same names via the confirmed decisions)
