---
id: c1
slug: team-channel-announcements
owns:
  - skills/threadmill/references/team-comms.md
  - skills/threadmill/references/field-yml-schema.md
  - skills/threadmill/SKILL.md
  - skills/threadmill/references/handoffs.md
  - skills/threadmill/references/peasant-comms.md
depends_on: []
done_when: "With team.announce enabled, a milestone's start, PR-open, and done each yield exactly one marker-tagged comment on its linked ticket (repeat runs add none), and with the team: block absent behavior is unchanged from today."
---
## Scope
Create `references/team-comms.md`: the opt-in team-channel abstraction — GitHub ticket-comment primary via `gh`, host Slack MCP as best-effort mirror, degrading gracefully with a logged note — and the announcement duty: the Peasant posts before start, at PR-open, and at done, idempotent via HTML comment markers (`<!-- threadmill:announce:<id>:<event> -->`), Threadmill as fallback poster. Add the one-status-surface policy clause. Document the new top-level `team:` field.yml block (absent = today's behavior) in field-yml-schema.md; wire SKILL.md Phases 3/5; cross-ref lines in handoffs.md and peasant-comms.md.

## Out of scope
- Approval mechanics, record, or enforcement (gate area) — this milestone only defines message carriage.
- Board ticket pick-up and PR↔ticket linking mechanics (c2).
- Any Slack bot/API wiring — host MCP tools are opportunistic, never required, never blocking.
- Changing behavior for any existing field.yml profile (all new knobs default off/absent).

## Expected coordination
- gate also edits SKILL.md (approval-gate text in Phase 4/launch); comms claims only the Phase 3 notification-setup text and the Phase 5 PR-flow announcement lines — merge at synthesis.
- anchor owns field-yml-schema.md `project.*`; c1 adds only the new top-level `team:` block (decision 0803) and touches nothing under `project.*` or `workflow.*`.
- c2 and c3 consume this channel abstraction; their reference files link here rather than redefining it.
