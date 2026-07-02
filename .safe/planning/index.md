---
confer_id: ""
---
# Planning — Threadmill meeting-driven controls (2026-07-02)

## STATUS
- Last updated: 2026-07-02T11:35:00Z by planner
- Areas: gate ✅ drafted · anchor ✅ drafted · throttle ✅ drafted · comms ✅ drafted
- Decisions: 15 raised · 15 to-confirm · 0 confirmed
- Next step: P5 batch review of decisions 0501–0503, 0601–0605, 0701–0703, 0801–0804 with the user, then P6 synthesis (merge shared-file edits: SKILL.md gate+anchor+comms; field-yml-schema.md gate+anchor+throttle+comms; launch-modes.md gate+throttle; assign unowned files: threadmill-resume/SKILL.md → throttle, field-config/panel-config SCHEMA rows → gate, remediation.md line → comms)

## Decisions index
- 0501 gate approval record — to-confirm (recommend .safe/approvals/<id>.json)
- 0502 gate complexity tiering — to-confirm (recommend planner-flags + engineer-escalates)
- 0503 gate spec staleness — to-confirm (recommend sha256 hash-bind, stale on edit)
- 0601 anchor binding location — to-confirm (recommend planning/index.md frontmatter, field.yml seed)
- 0602 anchor cites shape — to-confirm (recommend cites: list, required iff anchored)
- 0603 anchor out-of-doc default — to-confirm (recommend defer-to-backlog)
- 0604 anchor gate extension — to-confirm (recommend sanity-gate point 8)
- 0605 anchor no-guess enforcement — to-confirm (recommend UNVERIFIED: clause-marker)
- 0701 throttle default policy — to-confirm (recommend ask-once-recommend-3)
- 0702 throttle launch order — to-confirm (recommend natural id order)
- 0703 throttle wave semantics — to-confirm (recommend waves stay DAG levels)
- 0801 comms board provider — to-confirm (recommend issue-backed GitHub Projects)
- 0802 comms green-tick return — to-confirm (recommend reaction-or-reply on ask comment)
- 0803 comms config placement — to-confirm (recommend new top-level team: block)
- 0804 comms PM-interview transport — to-confirm (recommend batched GitHub issue)

## The goal (distilled intent)

Make the Threadmill skill-set enforce the working agreements set on the Hooper team's 2026-07-02
"Stories & sprints" meeting (Jonathan), so the failure modes named there cannot recur on any
Threadmill-driven project:

1. **Human ready-to-build gate** — today NO human approval sits between "milestone passed the
   mechanical sanity gate" and "a Peasant starts coding" (start is DAG-only:
   `skills/threadmill/SKILL.md` sanity gate, `references/ledger-protocol.md` depends_on gate,
   `references/launch-modes.md` Wave 1). Required: per-milestone human approval — engineer first,
   product green-tick for complex items — enforced at bootstrap and at the Peasant's gate.
2. **Source-of-truth anchoring + "no I guess"** — a run/plan must bind to a named
   source-of-truth document; milestones cite the section they implement; work not in the source
   doc goes to the decision queue / backlog, never silently built; claims about a spec must carry
   a citation, never the agent's recollection.
3. **Parallelism throttle** — there is no cap today (pure DAG). Required: a max-parallel knob +
   chunked waves ("start with three things"), conservative default.
4. **Visibility & communication** — announce start/finish per milestone (over-communication),
   integrate with a ticket board (PR↔ticket linking, agents pick up board tickets), deliver the
   green-tick approval as a message, route open product decisions to PMs as an interview.
5. **One status surface** — team-facing status folds into the project's single sprint doc/board;
   Threadmill must not generate extra team-facing status documents (internal safe records stay —
   they are coordination, not team status).

**Hard constraints:** zero-dependency Node stdlib only (no package.json); backwards compatible —
existing `field.yml` profiles keep working, new knobs default to today's behavior; follow the
existing config patterns (`workflow.pr_gate` list-of-commands, `confer.*` env > field.yml >
default two-layer); the milestone contract stays `bootstrap-agents.mjs`-parser compatible (flat
YAML frontmatter, `## Scope` first-line rule); Threadmill stays project-agnostic — Hooper
specifics are field.yml VALUES, never hardcoded.

**Non-goals:** executing these improvements (this run plans only — stop at P7 handoff); any
Notion API integration; rewriting the safe protocol; new external dependencies.

## Run mode note

Confer probe (`confer.mjs --list-models`, codex and agy) returned an empty list → no second model
bound → P1.5 is a no-op per contract; plan is made solo, `confer_id: ""`.

This run uses **read-only in-session area planners** (Plan agents) that return drafts as text;
the **orchestrator persists every file** under `planning/`. The one-writer-per-file invariant
holds trivially (single writer = planner/orchestrator); area ownership boundaries below still
scope what each planner reasons about.

**Record location (repo convention, per the previous run's run.json notes):** plain local git
commits into `.safe/planning/` on branch `planning/confer-plan-panel` (local-only) — not
`safe-write --stage`. `gh/main`'s `.ledger/` is a stale v9-era record (its run.json still points
at base `traktor-v7-smooth-chat-rebrand`); safe-write refuses it, which confirms main is not the
live coordination base here.

## Areas

- **gate** — design the human ready-to-build approval gate (approval record, field.yml knob,
  enforcement at bootstrap + Peasant gate + wave launch, resume semantics); primary owns:
  `skills/threadmill/SKILL.md`, `references/ledger-protocol.md`, `references/launch-modes.md`,
  `bin/bootstrap-agents.mjs`, `references/field-yml-schema.md` (workflow.*); planner plan-gate.
- **anchor** — source-of-truth binding + citation discipline (planning intake, milestone
  contract `source:` field, out-of-doc rule, "no I guess"); primary owns:
  `skills/threadmill-parallel-planning/**`, the threadmill SKILL.md "For planners" contract,
  `references/field-yml-schema.md` (project.*); planner plan-anchor.
- **throttle** — parallelism cap + chunked waves; primary owns: `references/launch-modes.md`
  (wave runbook), `references/field-yml-schema.md` (multi_agent.*), `run.json` waves semantics;
  planner plan-throttle.
- **comms** — start/finish announcements, board/PR↔ticket integration, green-tick delivery
  channel, PM-interview routing for decisions, one-status-surface policy; primary owns:
  `references/peasant-comms.md`, `references/handoffs.md`, notifications schema, SKILL.md
  Phases 3/5; planner plan-comms.

**Overlaps flagged upfront:** gate↔comms (gate owns the approval mechanics/record; comms owns
the delivery channel of the ask/tick), gate↔throttle (both touch wave launch — throttle owns
wave sizing, gate owns the approval check at launch). Planners record cross-area assumptions as
decisions/expected_coordination; synthesis (P6) reconciles.

**Decision numbering ranges** (collision-free, and clear of 01xx–04xx ids cited in skill docs
from archived runs): gate 05xx · anchor 06xx · throttle 07xx · comms 08xx.

## Open cross-area threads
(none yet)

## Decisions index
(none yet)
