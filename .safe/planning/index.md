---
confer_id: "2026-07-02-1359-meeting-controls-plan"
---
# Planning — Threadmill meeting-driven controls (2026-07-02)

## STATUS
- Last updated: 2026-07-02T12:40:00Z by planner
- Plan: **SAFE-READY** — P6 synthesis done (final milestones m1–m4 under `milestones/`, owns disjoint, DAG m1→{m3,m4}, m2 independent), finisher run (/simplify applied; /code-review low: --ready-gate made escalation-only, stale next-step fixed here)
- Areas: gate ✅ synthesized · anchor ✅ synthesized · throttle ✂️ CUT (0701 rejected) · comms 🅿️ PARKED (board deferred)
- Decisions: 15 raised · 10 confirmed · 1 rejected · 4 parked
- Next step: EXECUTION (a separate user decision — nothing launched): `node ~/.claude/skills/traktor/bin/bootstrap-agents.mjs /Users/m/projects/threadmill/.safe/planning/milestones` then load the threadmill skill (Regime 3). Comms unparks by re-invoking /threadmill-pp once the team board exists.

## Batch review outcome (2026-07-02, marek)
- **throttle CUT:** user corrected the premise — "less parallel" means fewer CONCURRENT
  THREADMILL RUNS (a human practice, deliberately not configurable), not a per-run Peasant cap.
  th1/th2 dropped; ONE sentence lands in launch-modes.md via m4. 0702/0703 confirmed but dormant
  (0703 is today's semantics anyway).
- **comms PARKED:** board skipped "na razie" — 0801–0804 + c1–c3 wait until the team board
  exists; approval delivery falls back to the terminal (built into the gate design).
- **Final synthesis scope: gate (g1–g3) + anchor (a1–a3) + the one throttle sentence.**

## Decisions index
- 0501 gate approval record — confirmed: `<SAFE>/approvals/<id>-<slug>.json`
- 0502 gate complexity tiering — confirmed: planner flags `approval: product`, engineer escalates
- 0503 gate spec staleness — confirmed: sha256 hash-bind, edit ⇒ stale ⇒ re-ask
- 0601 anchor binding location — confirmed: planning/index.md frontmatter + field.yml seed
- 0602 anchor cites shape — confirmed: cites: list, required iff anchored
- 0603 anchor out-of-doc default — confirmed: defer-to-backlog via decision
- 0604 anchor gate extension — confirmed: sanity-gate point 8
- 0605 anchor no-guess enforcement — confirmed: UNVERIFIED: clause-marker
- 0701 throttle default policy — REJECTED (no knob; human practice across runs)
- 0702 throttle launch order — confirmed: natural id order (dormant — no cap ships)
- 0703 throttle wave semantics — confirmed: waves stay DAG levels (status quo)
- 0801 comms board provider — PARKED until board exists
- 0802 comms green-tick return — PARKED until board exists
- 0803 comms config placement — PARKED until board exists
- 0804 comms PM-interview transport — PARKED until board exists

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

*(Historical P2 decomposition — planner briefs live under `areas/`. The FINAL partition is by
file, see `milestones/` m1–m4 `owns:`; the overlaps below were resolved there, throttle was cut,
comms parked.)*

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

> Reviewed via confer 2026-07-02-1359-meeting-controls-plan — see
> .safe/confer/2026-07-02-1359-meeting-controls-plan.md (status: consensus). Five contract
> refinements folded into m1/m3/m4 pre-dispatch (record shape/filename, escalated-union,
> fail-closed, fold/PR re-check, brief provenance).
