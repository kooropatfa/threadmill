---
id: f2
slug: confer-plan-schema-join
depends_on:
  - f1
owns:
  - skills/threadmill-parallel-planning/references/planning-ledger.md
done_when: planning-ledger.md documents `confer_id` in the index.md schema, documents the bidirectional read-both join (plan→confer by confer_id, confer→plan by plan) with graceful-missing behavior, and a selftest round-trip proves both directions resolve.
---
## Scope
Single owner for the planning schema + join. Document `confer_id: <gid>` in the planning `index.md` frontmatter schema (planning-ledger.md:125-150) — a scalar holding the latest/gating confer's gid (0202 single-latest), empty when solo. Document the bidirectional read-both join: plan→confer via `confer_id`, confer→plan via F1's `plan:` field, both keyed on the shared gid (0201 id-only). Specify graceful-missing (0203): a dangling/empty link never crashes — the plan renders without a confer, and vice versa. Add a selftest round-trip scenario.

## Done when
Schema carries `confer_id`; the join is documented both directions with graceful-missing; a selftest proves a plan+confer with matching gid resolve each other.

## Out of scope
- The confer-record `plan:` field + mint (F1 owns confer.mjs).
- pp stamping confer_id (F3).
- The panel surfacing the link (F4).

## Expected coordination
Depends on F1 (the gid shape + the confer-side `plan:` field). Publishes the plan-side field name `confer_id` and the join key (`plan.confer_id === confer.confer_id`) that F3 stamps and F4 reads.
