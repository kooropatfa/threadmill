---
id: g1
slug: ready-gate-contract
owns:
  - skills/threadmill/SKILL.md
  - skills/threadmill/references/field-yml-schema.md
depends_on: []
done_when: "grep finds workflow.ready_gate (default []) and the approvals/<id>-<slug>.json record shape in field-yml-schema.md, and the optional approval: frontmatter key plus its sanity-gate line in SKILL.md's For-planners contract"
---
## Scope
Specify the gate contract in docs: `workflow.ready_gate` in field-yml-schema.md — a pr_gate-style list of required approval tiers (`engineer`|`product`), default `[]` = gate off = today's behavior — plus the `.safe/approvals/<id>-<slug>.json` record shape (required tiers; per-tier `{tier, by, at, via, spec_sha, note}` entries; sha256 spec binding; derived `status: pending|ready|stale`) beside the lock-file shape. In SKILL.md add the optional `approval: product` milestone-frontmatter key, one For-planners sanity-gate line, and gate mentions in Regime 3 and the Phase overview.

## Out of scope
- Any `.mjs` code change (bootstrap stamping is g2; field-config/panel-config SCHEMA rows are a cross-area note)
- Enforcement runbooks in ledger-protocol.md / launch-modes.md (g3 owns those files)
- The delivery channel of the approval ask / green tick (area comms)
- Changing the default behavior of existing profiles — `ready_gate` absent or `[]` must mean exactly today's DAG-only start

## Expected coordination
- area anchor also edits SKILL.md's For-planners contract (its `source:` field) — both additions are new optional frontmatter keys plus one sanity-gate line each; keep edits additive so synthesis merges cleanly
- area comms consumes the approvals record shape for green-tick delivery — field names (`milestone`, `required`, `approvals[].tier/by/at/via/spec_sha`, `status`) freeze here
