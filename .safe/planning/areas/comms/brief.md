# Brief — plan-comms (area: comms)

You are the area planner `plan-comms` in a parallel planning run over the Threadmill skill repo
at `/Users/m/projects/threadmill`. You are READ-ONLY: explore the repo, then RETURN your drafts as
text in the output format below; the orchestrator persists them. You are not a Ledger member.

AREA CHARTER: Design **visibility & communication**: per-milestone start/finish announcements
(over-communication), ticket-board integration (PR↔ticket linking; agents pick up board tickets
as work), the delivery channel for the human green-tick approval, PM-interview routing for open
product decisions, and the one-status-surface policy (no extra team-facing status documents).
PRIMARY OWNS PREFIX: `skills/threadmill/references/peasant-comms.md`,
`skills/threadmill/references/handoffs.md`, the notifications block of
`skills/threadmill/references/field-yml-schema.md`, and the notification/PR phases (3 and 5) of
`skills/threadmill/SKILL.md`. Flag any change you need OUTSIDE these as a cross-area note — do
not silently claim it.

DISTILLED INTENT + CONSTRAINTS (from index.md):
The 2026-07-02 Hooper meeting: over-communicate — post even trivial "I'm working on X" updates
BEFORE starting; a board (likely GitHub Projects, Jonathan sets it up) will link tickets to PRs,
"set up in a way where agents should be able to pick up that work — here is a defect, go fix it,
come back with a PR"; spec approval can be "a message — mark the green tick and it starts";
open spec questions go to the PMs as an interview (Slack/email); creating separate status
documents is prohibited — one status surface. Today: Slack is only an opt-in notification
channel driven by the agent (no bot wiring); GitHub integration is PR/CI only (`gh` CLI) — no
issues/boards; out-of-scope findings go to the internal `backlog/`, not the team board.
Constraints: zero-dep Node stdlib; `gh` CLI is the only GitHub access path (note: fine-grained
PATs have API-scope gotchas — Checks API blocked, Projects v2 needs `project` scope — verify and
design around); Slack has NO API access from Threadmill (the agent's host may have Slack MCP
tools, availability varies per session — design must degrade gracefully); backwards compatible
(all integrations opt-in via field.yml, default off); project-agnostic (board id/URL, channel
names are field.yml values).

YOUR JOB:
1. Explore your slice: peasant-comms.md (threads, inbox), notifications schema + SKILL.md Phase 3
   (channels, Slack DM thread-continuity), Phase 5 (PR flow, gh usage), handoffs.md, backlog
   mechanics. Reuse patterns before inventing.
2. Decide and specify: (a) announcement hooks — WHICH transitions fire a team-visible update
   (claim/start, PR-open, done?) and through what channel abstraction; (b) board integration
   shape — field.yml block (e.g. `project.board`: provider github-projects, board ref), PR↔ticket
   linking (gh sub-issue? "Closes #N"? project item field?), and the pick-up-a-ticket entry path
   (a board ticket becomes a milestone/backlog item — where does it enter Threadmill?);
   (c) green-tick delivery — how the approval request reaches the human OUTSIDE the terminal
   (message with the spec + explicit approve token; who: engineer vs product) — the approval
   RECORD/mechanics belong to area `gate`, you own only the channel; (d) PM-interview routing —
   how a `to-confirm` decision file becomes a question to a PM (message shape, where the answer
   lands back); (e) one-status-surface — a policy clause for the skill docs: which Threadmill
   outputs are team-facing (must fold into the project's board/sprint doc) vs internal (safe).
3. Draft 1–3 milestones for your area in the traktor "For planners" shape (below).
4. For every genuine product/design decision: ONE decision file, `recommended` + `status: to-confirm`,
   keep planning under the recommendation. Your numbering range: **08xx** (0801, 0802, …).

MILESTONE SHAPE (bootstrap-parser compatible — follow exactly):
```
---
id: <short id, e.g. c1>
slug: <kebab-slug>
owns:
  - <glob>
depends_on: []
done_when: "<one testable sentence>"
---
## Scope
<the real scope, ≤80 words, on the FIRST non-empty line under the heading>

## Out of scope
- <bullet 1>
- <bullet 2>
- <bullet 3>

## Expected coordination
- <optional>
```

DECISION FILE SHAPE (planning-ledger.md schema):
```
---
id: 08xx-comms-<slug>
area: comms
raised_by: plan-comms
created: 2026-07-02T11:00:00Z
status: to-confirm
recommended: <option key>
chosen: null
confirmed_by: null
confirmed_at: null
affects_milestones: [<ids>]
artifact: null
options:
  - key: <k>
    label: <label>
    tradeoff: <one line>
---
## Decision
<the question>

## Why this matters now
<one line>

## Recommendation & assumption (planning proceeds under this)
<one line>
```

OUTPUT FORMAT (your ENTIRE final reply — nothing else):
For each file:
===FILE: areas/comms/milestones/<id>-<slug>.md===
<file content>
===END===
===FILE: decisions/08xx-comms-<slug>.md===
<file content>
===END===
Then:
===CROSS-AREA===
<bullets: anything you need from gate/anchor/throttle, or globs you need outside your prefix>
===SUMMARY===
<5 lines max: what you designed, key recommendation(s)>
