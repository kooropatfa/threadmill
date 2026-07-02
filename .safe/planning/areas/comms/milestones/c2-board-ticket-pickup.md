---
id: c2
slug: board-ticket-pickup
owns:
  - skills/threadmill/references/board-integration.md
depends_on: [c1]
done_when: "Given team.board configured, picking up ticket #N produces a backlog-shaped safe ticket whose frontmatter carries the ticket ref and a PR whose body contains Closes #N, using only Issues-scope gh calls; with team.board absent nothing changes."
---
## Scope
Create `references/board-integration.md`: the pick-up-a-ticket entry path — "work on ticket #N" plus a boot-triage sweep over `team.board.ticket_label` issues → a backlog-shaped safe ticket carrying a `ticket:` frontmatter ref → normal regime classification; PR↔ticket linking — the ref flows into `agents/<id>.json` and Phase 5 writes `Closes #N` into the PR body (announcements from c1 target this ticket); the fine-grained-PAT degradation ladder (Issues API only, Projects v2 scope never required — verify at implement); and the boundary rule: internal `backlog/` findings are never auto-posted to the team board.

## Out of scope
- Projects v2 column automation — the board's built-in auto-add/auto-close workflows are board-side setup, not Threadmill code.
- The human ready-to-build gate on picked-up tickets (gate area) — pick-up ends at "safe ticket exists".
- Auto-promoting internal `backlog/` tickets to the team board (explicit user action only).
- Milestone `source:`/`cites:` citation semantics (anchor area).

## Expected coordination
- gate's `bin/bootstrap-agents.mjs` must tolerate and carry an optional `ticket:` frontmatter key into `agents/<id>.json` (one parser line) — thread with gate.
- anchor's planned `cites:` key shares the same flat frontmatter — coordinate key names so both parse.
- One clarifying line in `references/remediation.md` (backlog stays internal, never team-posted) — outside comms' prefix, hand to synthesis.
