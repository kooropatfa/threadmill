---
id: fc5
slug: liveness-for-in-session-peasants
area: contract
depends_on: []
owns:
  - skills/threadmill/references/peasant-comms.md
  - skills/threadmill/references/launch-modes.md
done_when: `references/peasant-comms.md` states that a Peasant dispatched as an in-session agent emits its own beat at every step boundary rather than relying on `safe-run.mjs` as a side effect, gives the exact `safe-beat.mjs` call a brief must carry, and names branch-commit recency as the second liveness input the silent-peasant tree reads before it may classify a member dead; and `references/launch-modes.md`'s dispatch-brief section carries that beat mandate in the paste-ready wording, so a brief copied verbatim produces a member the tree can read.
cites:
  - "backlog:20260910-0030-beat-clock-reads-healthy-subagent-peasants-as-dead — observed across three waves"
  - "§8.3 — the toolchain friction the previous run had to work around"
  - "the three status clocks in peasant-comms.md — liveness is the one that failed in this dispatch mode"
---
## Scope

Fix the contract that made the monitoring tree unreliable. The liveness clock is the tail of a beat JSONL, specified as emitted by the agent's loop every ~minute — true for a Peasant driving a terminal, false for one dispatched as an in-session agent, which beats only when it happens to wrap a command in `safe-run.mjs`. Long stretches of reading and editing produce no beat at all.

- **The failure is in the dangerous direction.** The tree reported **dead** for working members, and
  the previous run only avoided acting on it because the orchestrator hand-checked branch commit times
  every time a dot went red — the exact manual step the three clocks exist to remove.
- **The commit column was honest throughout**, which is the hint: name it as a second input the tree
  must consult before classifying a member dead, rather than inventing a new signal.
- This is a **contract** milestone, not a code one: state the beat mandate where a dispatched Peasant
  will actually read it (the brief), because a Peasant never reads the reference file it is governed by.

## Out of scope

- Editing any bin. `safe-beat.mjs`, `safe-table.mjs` and `panel-metrics.mjs` are fc2's; the tree's
  implementation is not in this run at all.
- `skills/threadmill/SKILL.md` (fc6's) and `references/safe-protocol.md` (fc6's).
- Changing the beat cadence itself, or the beat-tier location.
- Retrofitting beats into the previous run's already-collected members.

## Expected coordination

fc6 owns `safe-protocol.md` and `SKILL.md`, both of which reference the clocks — thread any wording
that has to agree across the two milestones rather than editing across the boundary. fc2 owns the bins
that emit beats; if the mandate needs a flag they do not have, thread it instead of assuming it.
