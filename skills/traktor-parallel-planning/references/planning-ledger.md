# The planning tier — `.ledger/planning/`

This is the one new mechanic `/traktor-parallel-planning` owns. Everything else (the `--stage`
write path, git threads, the boot ritual, the milestone contract, the sanity gate, end-of-run
cleanup) is cited from the `traktor` skill's `references/` and `SKILL.md`. The planning tier is
durable git-tier state: it lives on the default branch, is committed from the first moment via
`bin/ledger-write.mjs --stage`, and survives restart/sleep/crash/branch-switch. It is **not** the
beat tier — nothing about planning lives in `/tmp` or in a session's memory.

## Layout

```
.ledger/planning/
  index.md                          # planning handoff + state. SOLE WRITER: orchestrator (planner).
  decisions/
    0007-auth-session-store.md      # ONE decision per file. SOLE WRITER: the planner that raised it;
                                    #   the to-confirm→confirmed flip is written by the orchestrator
                                    #   after batch review.
  areas/
    auth/
      brief.md                      # the planner's brief. SOLE WRITER: orchestrator (durable input).
      milestones/
        m-auth-1-login.md           # bootstrap-shaped DRAFT. SOLE WRITER: plan-auth.
        m-auth-2-session.md
      artifacts/
        session-flow.md             # sketches/diagrams rendered in AskUserQuestion preview.
                                    #   SOLE WRITER: plan-auth.
    payments/
      brief.md
      milestones/ …
      artifacts/ …
  milestones/                       # the FINAL synthesized set (gate-passed). SOLE WRITER: orchestrator.
    m1-auth.md                      #   THIS and only this is what bootstrap-agents.mjs reads.
    m2-payments.md
```

## Single-writer rules (this is the concurrency model)

The Ledger's invariant is **one writer per file**. The planning tier keeps it, which is what makes
parallel planners safe without any new locking:

- **No shared `decisions.md`.** One decision per file → two planners never touch the same file, so
  the only serialization needed is the cross-OS write-lock `ledger-write.mjs` already holds (it
  serializes the commit/push, not the content). There is no merge conflict because there is no
  shared file.
- **`decisions/<NNNN>-<area>-<slug>.md`** — sole writer is the raising planner. The single
  exception: after batch review the **orchestrator** writes the confirmation flip (`status`,
  `chosen`, `confirmed_by`, `confirmed_at`), one decision at a time.
- **`areas/<area>/`** — sole writer is that area's planner (mirrors a Peasant's worktree-ownership
  boundary). A planner never writes into another area's subtree; cross-area needs go through a git
  thread (`--send`/`--reply`).
- **`areas/<area>/brief.md`** — sole writer is the orchestrator. It is durable input, written
  before dispatch, re-dispatchable verbatim on resume.
- **`index.md`** and the final **`milestones/`** — sole writer is the orchestrator (exactly the
  `run.json` single-writer rule, but for planning).

All writes go through `ledger-write.mjs --stage`, so each is one atomic commit on the default
branch with the cross-OS `mkdir` write-lock + fetch/reset-to-base + rebase-retry — identical to
how Peasants write today. Per-file ownership means writes rarely even contend; when they do, the
lock resolves it.

## `decisions/<NNNN>-<area>-<slug>.md` — schema

The frontmatter carries everything `AskUserQuestion` needs (the question, options with tradeoffs,
the recommended/preselected option, the preview artifact path) **and** everything a successor
session or a GitHub teammate needs to act without the UI.

```markdown
---
id: 0007-auth-session-store
area: auth
raised_by: plan-auth
created: 2026-06-16T10:20:00Z
status: to-confirm                 # to-confirm | confirmed | rejected | superseded
recommended: redis                 # planning proceeds under THIS until the user says otherwise
chosen: null                       # set by the user (batch review, or a hand-edit / teammate on GitHub)
confirmed_by: null
confirmed_at: null
affects_milestones: [m-auth-2-session]
artifact: areas/auth/artifacts/session-flow.md   # rendered in the AskUserQuestion preview
options:
  - key: redis
    label: Redis-backed sessions
    tradeoff: fast, needs infra; recommended
  - key: jwt
    label: Stateless JWT
    tradeoff: no infra; logout/revocation harder
  - key: db
    label: DB-backed sessions
    tradeoff: simplest; extra query per request
---
## Decision
Where does auth store sessions?

## Why this matters now
m-auth-2 (session) can't scope its owns/done_when without this.

## Recommendation & assumption (planning proceeds under this)
Redis. m-auth-2 is being scoped assuming a Redis client dep and an infra-milestone dependency.
```

Field notes:
- **`status`** drives the batch review (`to-confirm` = pending; `confirmed`/`rejected`/`superseded`
  = resolved). The orchestrator scans for `to-confirm` in P5.
- **`recommended`** is the option planning runs under right now — the planner does not wait.
- **`chosen`** is the user's verdict; if it differs from `recommended`, the orchestrator re-opens
  the milestones in `affects_milestones` and re-runs the sanity gate.
- **`affects_milestones`** bounds the re-plan blast radius. Keep it honest — a decision can
  transitively affect dependents, which the whole-set sanity gate re-check catches.
- **`artifact`** is a path relative to `.ledger/planning/`; the orchestrator reads it and feeds it
  to `AskUserQuestion`'s `preview`.

### Confirming a decision (orchestrator, after batch review)

```sh
AGENT_ID=planner node ~/.claude/skills/traktor/bin/ledger-write.mjs \
  --stage ".ledger/planning/decisions/0007-auth-session-store.md" \
  --edit-cmd 'sed -i "" -e "s/^status: to-confirm/status: confirmed/" -e "s/^chosen: null/chosen: redis/" .ledger/planning/decisions/0007-auth-session-store.md' \
  --message "planning(planner): decision 0007 confirmed by user — Redis"
```

(Use whatever in-place edit the platform supports inside `--edit-cmd`; the point is the patch runs
in the `_ledger` worktree and the file stays the source of truth.)

## `index.md` — schema (planning handoff)

STATUS-first, like the run handoff, so a successor continues cold:

```markdown
# Planning — <goal title>

## STATUS
- Last updated: <utc> by planner
- Areas: auth ✅ drafted · payments ⏳ planning · data ✅ drafted · ui ⏳ planning
- Decisions: 8 raised · 5 to-confirm · 3 confirmed
- Next step: <single concrete next action>

## The goal (distilled intent)
<the goal + hard constraints + non-goals from P1 intake>

## Areas
- auth — <charter>; primary owns: app/auth/**; planner plan-auth
- payments — <charter>; primary owns: app/payments/**; planner plan-payments

## Open cross-area threads
- plan-auth → plan-payments (event-shape) — awaiting

## Decisions index
- 0007 auth session store — to-confirm (recommend redis)
```

## Resume

A fresh session that finds `.ledger/planning/index.md` reads it FIRST (STATUS, area states, next
step), then every `decisions/*.md`, then each area's drafts/artifacts — and continues with zero
re-discovery questions:

- Areas marked `planning` → re-dispatch their planner from the durable `areas/<area>/brief.md`
  (verbatim).
- New `to-confirm` decisions → batch review.
- All areas drafted + decisions resolved → synthesis (P6).

Because every artifact is a committed git blob on the default branch, the boot ritual's
`git fetch <remote> <base>` first guarantees the latest state, and branch-switch/sleep/crash lose
nothing. This is the *planning* resume; `/traktor-resume` is the *execution* resume — they key off
different files (`index.md` vs `agents/*.json` + `run.json`) and never collide.

## Lifecycle

`.ledger/planning/` survives on its own: the `traktor` end-of-run ritual
(`references/ledger-protocol.md`) deletes `agents/*`, `threads/*`, `checklist.md`, `run.json`, and
resolved escalations — but NOT `backlog/` and NOT `planning/`. The planning tier is the audit
trail of *why* the plan looks the way it does (decisions, rejected options, sketches), so it
persists like `backlog/`. Delete it deliberately when it's no longer useful; git history keeps the
record either way.
