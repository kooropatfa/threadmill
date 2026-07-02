---
id: m3
slug: bootstrap-stamp
owns:
  - skills/threadmill/bin/bootstrap-agents.mjs
  - skills/threadmill/bin/field-config.mjs
  - skills/threadmill/bin/panel-config.mjs
depends_on: ["m1"]
done_when: "node bootstrap-agents.mjs over a fixture milestones dir with ready_gate [engineer] seeds agent files carrying approval.required plus the spec sha256 and prints one UNAPPROVED line per milestone lacking a ready approvals/ record, output is byte-identical to today with the knob absent, and both SCHEMA registries list workflow.ready_gate"
cites:
  - "decision:0501-gate-approval-record"
  - "decision:0502-gate-complexity-tiering"
  - "decision:0503-gate-spec-staleness"
---
## Scope
Teach bootstrap-agents.mjs the gate: resolve `workflow.ready_gate` from field.yml (zero-dep flat-YAML read in the frontmatter-parser style; `--ready-gate <tiers>` CLI override), union each milestone's `approval:` escalation, stamp `approval: {required, spec_path, spec_sha}` (node:crypto sha256 of the milestone doc) into seeded `agents/<id>.json`, cross-check `.safe/approvals/` and print one `UNAPPROVED <id>` line per missing, tier-incomplete or sha-stale record — warn, never refuse to seed; knob absent → seeding byte-identical to today; add one `workflow.ready_gate` SCHEMA row to field-config.mjs and panel-config.mjs.

## Out of scope
- Writing approval records — humans grant via the safe-write `--stage` one-liner m4 documents; a dedicated `--approve` mode in safe-write.mjs is backlog, not this milestone
- Launch/blocking semantics (m4 owns the protocol docs)
- Carrying `cites:` into agent files (tolerate-and-ignore is enough; carry-through is a future hook)
- Any behavior change with the knob absent

## Expected coordination
- Consumes the record + agent-file field names frozen in m1 — open a thread if any name must move
