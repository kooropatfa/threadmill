---
id: g3
slug: gate-enforcement-protocol
owns:
  - skills/threadmill/references/ledger-protocol.md
  - skills/threadmill/references/launch-modes.md
depends_on: ["g1"]
done_when: "ledger-protocol.md boot-ritual step 8 and the launch-modes.md wave runbook both contain the fetch-first approval re-check with waiting_for_human semantics, and approvals/ appears in both the safe tree diagram and the end-of-run cleanup list"
---
## Scope
Wire enforcement into the protocol docs. ledger-protocol.md: add `approvals/` to the safe tree; a "Ready-to-build gate" section — the human grants via a ready-made `safe-write.mjs --stage` one-liner the Threadmill prints (AGENT_ID=user, or Threadmill relay with `--on-behalf-of user` after an explicit human utterance; an agent NEVER self-approves or de-escalates a tier); extend boot-ritual step 8 (fetch-first approval re-check alongside depends_on; unmet → `waiting_for_human` + `blocked_on {type: human, ref: approval:<id>}`, re-check on beat cadence); add `approvals/*` to end-of-run cleanup. launch-modes.md: waves launch (Auto) or print paste-commands (Manual) only for approved members; asks fire one wave early; sha-stale → escalate, never start.

## Out of scope
- The knob and record shapes themselves (frozen in g1)
- bootstrap-agents.mjs behavior (g2)
- Wave sizing / max-parallel chunking (area throttle owns that part of the runbook)
- How the ask/tick reaches Slack, a board, or a PM interview (area comms)

## Expected coordination
- area throttle edits the same launch-modes.md wave runbook — gate's launch condition lands as its own bullet ("member is approved") so eligibility composes: depends_on done AND approval ready AND a throttle slot free
- area comms delivers the ask this milestone specifies at file level; the printed one-liner + milestone spec digest is the payload comms relays
