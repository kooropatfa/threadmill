# plan-comms — cross-area notes + summary (P3 output)

## Cross-area
- **gate:** comms delivers the green-tick ask and observes the tick (decision 0802), handing gate a normalized approval event `{milestone, approver, at, url}`; gate owns the approval record, enforcement (bootstrap/Peasant gate/wave launch), and resume semantics. Both areas edit `skills/threadmill/SKILL.md` — comms claims only Phase 3 notification-setup text and Phase 5 PR-flow/announcement text; synthesis must sequence the merges.
- **gate (bootstrap):** need `bin/bootstrap-agents.mjs` (gate's prefix) to tolerate an optional flat `ticket:` frontmatter key on milestone documents and carry it into `agents/<id>.json` — one parser-line change.
- **anchor:** the `ticket:` key must coexist with anchor's planned `cites:` key in the same flat frontmatter (coordinate names); the green-tick ask embeds anchor's source citation, so the citation string must be reachable from the milestone document; comms adds a NEW top-level `team:` block to field-yml-schema.md (0803) and touches nothing under anchor's `project.*`; need one pointer line inside `skills/threadmill-parallel-planning/**` (anchor's prefix) triggering the c3 interview dispatch when the decision queue holds `to-confirm` items.
- **throttle:** no schema need from comms; chunked waves only change WHEN per-milestone start announcements fire (at claim, before work) — wave launches themselves are not team-announced (one-status-surface).
- **Globs needed outside my prefix:** three NEW files `skills/threadmill/references/team-comms.md`, `references/board-integration.md`, `references/approval-delivery.md` (claiming for comms unless contested), plus one clarifying line in `references/remediation.md` (internal `backlog/` is never auto-posted to the team board) — currently unowned; synthesis assigns.
- **PAT verification task for whoever implements first:** confirm `gh api .../issues/comments/<id>/reactions` reads with Issues scope on a fine-grained PAT (Checks API is known-blocked; Projects v2 is designed around, never required).

## Summary
Designed an opt-in `team:` layer (default absent = byte-identical behavior): marker-idempotent ticket-comment announcements at start/PR-open/done with best-effort Slack MCP mirroring; issue-backed board integration (`gh` Issues only, `Closes #N`, pick-up-a-ticket path + boot sweep); green-tick ask as a ticket comment with reaction-or-reply return; batched PM interviews as one labeled issue; and a one-status-surface clause (team-facing = board/PR comments and PRs only, safe artifacts stay internal).
Key recommendations: 0801 issue-backed board; 0802 reaction-or-reply approval return; 0803 new top-level `team:` block; 0804 GitHub-issue PM interviews.
Three milestones: c1 channel+announcements+policy → c2 board pick-up/linking → c3 approval+interview delivery (c2, c3 depend on c1).
Everything is gh-CLI-only, zero-dep, project-agnostic, and backwards compatible.
