---
id: m3
slug: bootstrap-stamp
owns:
  - skills/threadmill/bin/bootstrap-agents.mjs
  - skills/threadmill/bin/field-config.mjs
  - skills/threadmill/bin/panel-config.mjs
depends_on: ["m1"]
done_when: "node bootstrap-agents.mjs over a fixture milestones dir with ready_gate [engineer] seeds agent files carrying approval.required plus the spec sha256 and prints one UNAPPROVED line per milestone lacking a ready approvals/ record, with the knob absent no approval key and no UNAPPROVED line appear, and both SCHEMA registries list workflow.ready_gate"
cites:
  - "decision:0501-gate-approval-record"
  - "decision:0502-gate-complexity-tiering"
  - "decision:0503-gate-spec-staleness"
---
## Scope
Teach bootstrap-agents.mjs the gate: resolve `workflow.ready_gate` from field.yml (zero-dep flat-YAML read in the frontmatter-parser style; a `--ready-gate` CLI flag may only ADD tiers, never remove — agents cannot de-escalate), union each milestone's `approval:` escalation, stamp `approval: {required, spec_path, spec_sha}` into seeded `agents/<id>.json` (sha semantics per decision 0503), cross-check `.safe/approvals/` and print one `UNAPPROVED <id>` line per missing, tier-incomplete or sha-stale record — warn, never refuse to seed; add one `workflow.ready_gate` SCHEMA row to field-config.mjs and panel-config.mjs.

## Out of scope
- Writing approval records — humans grant via the safe-write `--stage` one-liner m4 documents; a dedicated `--approve` mode in safe-write.mjs is backlog, not this milestone
- Launch/blocking semantics (m4 owns the protocol docs)
- Carrying `cites:` into agent files (tolerate-and-ignore is enough; carry-through is a future hook)

## Expected coordination
- Open a thread with m1's owner if any frozen field name must move

## Confer refinements (binding — confer 2026-07-02-1359)
- The UNAPPROVED check evaluates the EFFECTIVE required set: stamped/unioned `approval.required`
  ∪ the approval record's `escalated` list (shape frozen in m1).
- Record filename is `<SAFE>/approvals/<id>-<slug>.json`; `spec_sha` = sha256 of the exact file
  bytes at `spec_path`.
