---
id: g2
slug: bootstrap-approval-stamp
owns:
  - skills/threadmill/bin/bootstrap-agents.mjs
depends_on: ["g1"]
done_when: "node bootstrap-agents.mjs over a fixture milestones dir with ready_gate [engineer] seeds agent files carrying approval.required plus the spec sha256 and prints one UNAPPROVED warning line per milestone lacking a ready approvals/ record, while with the knob absent output is byte-identical to today"
---
## Scope
Teach bootstrap-agents.mjs the gate: resolve `workflow.ready_gate` from field.yml (minimal flat-YAML read in the same zero-dep style as its frontmatter parser; `--ready-gate <tiers>` CLI override), union each milestone's `approval:` frontmatter escalation, and stamp `approval: {required, spec_path, spec_sha}` (sha256 of the milestone doc via node:crypto) into the seeded `agents/<id>.json`. Gate off → seeding byte-identical to today. Cross-check `.safe/approvals/` and print one `UNAPPROVED <id>` line per milestone whose record is missing, tier-incomplete, or sha-stale; warn, never refuse to seed.

## Out of scope
- Writing approval records (humans grant via the safe-write `--stage` one-liner; g3 documents it)
- A dedicated `--approve`/`--check-approval` mode in safe-write.mjs (backlog; outside this area's prefix)
- Launch/blocking behavior — enforcement semantics live in the g3 protocol docs
- SCHEMA registry rows in field-config.mjs / panel-config.mjs (cross-area note)

## Expected coordination
- needs g1's frozen record + agent-file field names before landing — open a thread if any name moves
- area throttle touches wave semantics, not bootstrap; no shared file expected
