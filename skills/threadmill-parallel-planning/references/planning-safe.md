# The planning tier — `<SAFE>/planning/`

This is the one new mechanic `/threadmill-parallel-planning` owns. Everything else (the `--stage`
write path, git threads, the boot ritual, the milestone contract, the sanity gate, end-of-run
cleanup) is cited from the `threadmill` skill's `references/` and `SKILL.md`. The planning tier is
durable git-tier state: it lives in the record dir on the run's coordination branch (the
`threadmill` skill's `references/safe-protocol.md` → *Where the safe lives*), is committed from the
first moment via `bin/safe-write.mjs --stage`, and survives restart/sleep/crash/branch-switch —
durable across sessions through local git, reaching another machine only with the `safe.push`
mirror ON. It is **not** the beat tier — nothing about planning lives in `/tmp` or in a session's
memory.

## Layout

```
<SAFE>/planning/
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

The safe's invariant is **one writer per file**. The planning tier keeps it, which is what makes
parallel planners safe without any new locking:

- **No shared `decisions.md`.** One decision per file → two planners never touch the same file, so
  the only serialization needed is the cross-OS write-lock `safe-write.mjs` already holds (it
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

### The lock only protects the writers that go through it

**The orchestrator's own writes go through the same lock as everyone else's.** This is the rule the
list above implies and never states, and a run has already paid for the gap: while four area
planners were committing into the shared record worktree, the orchestrator ran a plain `git rm`
plus `git commit`, then a plain `git commit --amend` to correct that commit's message. A planner's
`--stage` landed between the two. The amend rewrote **the planner's** commit — the run ended up
with one commit carrying the orchestrator's message and the planner's diff (152 lines in a file
the message never mentions). Nothing was lost; the record simply started lying about what happened,
which is the one property a coordination record exists to have.

So: an orchestrator that needs to touch the record uses `safe-write.mjs --stage` (or whatever
committer the run is using) exactly as a planner does. Raw git in the record worktree is for the
moment **no planner is alive** — before the first dispatch, or after the last one reports.

**`--amend` deserves its own line, because it reads as safer than it is.** It looks like an
operation on *your* commit; it is an operation on **HEAD**, whoever HEAD happens to belong to right
now. Under a plain `git commit` a race ends with two commits and someone notices. Under `--amend`
it ends with one commit that is wrong, and nothing points at it. When a message needs fixing mid-run,
add a follow-up commit saying so and rewrite history later, if at all.

All writes go through `safe-write.mjs --stage`, so each is one atomic commit on the run's
coordination branch under the cross-OS `mkdir` write-lock — identical to how Peasants write today
(which branch that is, and when a commit is also mirrored to the remote: `safe-protocol.md` →
*Where the safe lives*). Per-file ownership means writes rarely even contend; when they do, the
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
- **`artifact`** is a path relative to `<SAFE>/planning/`; the orchestrator reads it and feeds it
  to `AskUserQuestion`'s `preview`.

### Confirming a decision (orchestrator, after batch review)

```sh
SAFE=$(node ~/.claude/skills/threadmill/bin/safe-resolve.mjs --intent write --print dir) || exit 1
#   write intent: a legacy-only record exits 4 and prints no dir — the `|| exit 1` turns that into
#   a stop instead of an empty $SAFE. Never re-derive the record dir with `test -d`.
AGENT_ID=planner node ~/.claude/skills/threadmill/bin/safe-write.mjs \
  --stage "$SAFE/planning/decisions/0007-auth-session-store.md" \
  --edit-cmd "sed -i '' -e 's/^status: to-confirm/status: confirmed/' -e 's/^chosen: null/chosen: redis/' $SAFE/planning/decisions/0007-auth-session-store.md" \
  --message "planning(planner): decision 0007 confirmed by user — Redis"
```

(Use whatever in-place edit the platform supports inside `--edit-cmd`; the point is the patch runs
in the `_safe` coordination worktree (legacy `_ledger`) and the file stays the source of truth.)

## `index.md` — schema (planning handoff)

STATUS-first, like the run handoff, so a successor continues cold. The file carries a small YAML
**frontmatter** header (the machine-readable planning state) above the STATUS-first body:

```markdown
---
confer_id: auth-session-store-3f9a2c    # gid of the latest/gating confer that reviewed this plan;
                                        #   "" (empty) when the plan was made solo (no confer). See below.
source_of_truth: "docs/specs/q3-auth-rfc.md"   # the doc this plan binds to (URL / file path / Notion
                                        #   link — opaque, never fetched); "" (empty) = unanchored,
                                        #   today's behavior. See below.
commit_granularity: per-file            # per-file (default) | per-unit — how often every Peasant this
                                        #   plan later dispatches turns work into a commit. Stamped at
                                        #   intake, beside source_of_truth. See below.
---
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

### `confer_id` — the plan → confer back-link (frontmatter scalar)

- **`confer_id`** is a **scalar** (a single string), **not a list**. It holds the **gid** of the
  *latest / gating* confer that reviewed this plan — the one whose consensus gates review-ready
  (decision **0202 single-latest**: a plan tracks exactly one confer, the most recent, not a
  history). When a new confer supersedes it, the planner overwrites `confer_id` with the new gid.
- **Empty when solo.** A plan made without any confer carries `confer_id: ""` (empty string) — the
  absence of a link is a first-class state, never a crash. `pp` (f3) stamps this field; the panel
  (f4) reads it.
- **The gid shape.** The value is a **gid** minted by `mintGroupId(subject)` in
  `skills/threadmill/bin/confer.mjs` — `<slug>-<6hex>`, matching `^[a-z0-9-]+-[0-9a-f]{6}$`
  (decision **0101 6hex**, **0103 single-source-of-truth** for the id shape). It is the **id
  alone** — no path, no filename (decision **0201 id-only**). The same value appears verbatim as
  `confer_id:` in the confer render-record frontmatter (see the join below), which is what makes
  the two sides resolvable.

### `source_of_truth` — the plan → source-doc anchor (frontmatter scalar)

Sits beside `confer_id` and follows the exact same scalar + graceful-empty pattern:

- **`source_of_truth`** is a **scalar** (a single string) naming the document this plan binds to —
  the sprint doc / RFC / spec the milestones must trace back to. The value is **opaque to
  tooling**: a URL, a repo file path, or a Notion link — never fetched, never parsed; humans (and
  the sanity gate's citation spot-check) read it.
- **Stamped at P1 intake** by the orchestrator (sole writer of `index.md`): the intake asks for
  the doc, offering the optional field.yml `project.source_of_truth` key as the default
  (`skills/threadmill/references/field-yml-schema.md`). field.yml is only the long-lived intake
  *default*; **this field is the binding** (decision **0601 plan-index**).
- **Empty = unanchored, first-class.** "none" at intake — or no field.yml key and nothing named —
  ⇒ `source_of_truth: ""`, which is **exactly today's behavior**: no anchoring rule switches on,
  nothing downstream changes. Same graceful-empty semantics as `confer_id`: never a crash, no
  badge, treated identically to the field being absent (pre-anchoring plans stay valid unchanged).
- **One scalar, latest binding only** — no history/list of source docs; a re-anchor overwrites the
  value (the `confer_id` single-latest precedent).
- **Non-empty switches on the anchoring discipline** (defined in the threadmill SKILL.md
  "For planners" contract — cited, not restated here): `cites:` becomes required on milestone
  drafts, the out-of-doc defer-to-backlog rule and the `UNVERIFIED:` no-guess clause apply, and
  the sanity gate spot-checks citation coverage. See "Anchoring" below.

### `commit_granularity` — the run-wide commit cadence (frontmatter scalar)

Third scalar beside `confer_id` and `source_of_truth`, same shape and the same graceful default:

- **`commit_granularity`** is a **scalar**, one of **`per-file`** (default) or **`per-unit`**. It is
  the schema-doc knob `field.yml workflow.commit_granularity`, recorded at the planning tier so the
  whole run inherits ONE answer (full rationale + the empirical case for the default:
  `skills/threadmill/references/field-yml-schema.md` → Commit granularity).
- **Asked once, at P1 intake**, alongside the source-of-truth binding — never per planner and never
  per Peasant. The orchestrator is the sole writer of `index.md`, so it stamps it there.
- **Read at dispatch.** `threadmill` reads this field when it writes Peasant briefs; every brief in
  the run carries the same cadence. A brief that omits it inherits `per-file`.
- **Absent = `per-file`**, exactly today's behaviour — a plan written before this field existed keeps
  working and its Peasants keep committing after every file.
- The `field.yml` key is the long-lived intake **default**; **this field is the binding for the run**,
  the same relationship `source_of_truth` has with `project.source_of_truth`.

## The plan ⇄ confer join (bidirectional read-both)

The plan and the confer record point at each other by the **shared gid**, and *either* side can be
read to resolve the other. Both directions key on the id alone (decision **0201 id-only** — the
link is the gid, never a stored path):

| Direction | Read this field… | …match it against | Resolves to |
| --- | --- | --- | --- |
| **plan → confer** | the plan's `index.md` frontmatter `confer_id` | the `confer_id:` field of each confer render-record | the confer that gated this plan |
| **confer → plan** | the confer render-record's `plan:` field (f1 emits it) | the `id` of each plan | the plan this confer reviewed |

The join predicate is exactly **`plan.confer_id === confer.confer_id`** for plan → confer, and
**`confer.plan === plan.id`** for confer → plan. Both keys are gids; a reader glob-scans the candidate
records and matches on equality — no path is ever dereferenced.

The confer side is emitted by `confer.mjs --render-record` (f1); its frontmatter is the fixed shape
below — `confer_id` and `plan` are the two fields the join reads (both verbatim, both gids):

```markdown
---
confer_id: auth-session-store-3f9a2c    # this confer's own gid (the join key plan.confer_id matches)
plan: m1-auth                           # back-link to the plan this confer reviews; "" when absent
subject: ["areas/auth/artifacts/session-flow.md"]
participants: [claude, codex]
status: consensus
turns: 4
created: 2026-06-16T10:20:00Z
closed: 2026-06-16T10:41:00Z
---
```

### Graceful-missing (decision 0203 — a dangling link NEVER crashes)

A link is a soft reference: the target may be missing (deleted, never written, or the field is the
empty string). **Resolution degrades; it never throws.** Both directions are required to be robust:

- **plan → confer, dangling:** a plan whose `confer_id` is `""` **or** points at a confer that no
  longer exists still renders — just *without* a confer (no confer badge / "made solo"). The reader
  treats "no match found" identically to "empty" — both yield "no linked confer", never an error.
- **confer → plan, dangling:** a confer whose `plan` is `""` **or** points at a plan that no longer
  exists still renders — just without the plan back-link. Same rule: no match ⇒ no link, not a crash.

The contract for any consumer (f4's panel included): scan-and-match, and if the match set is empty,
render the record standalone. Never dereference a link as a path; never assume the target exists.

## Selftest — plan ⇄ confer round-trip

This is a checkable spec-scenario (exact frontmatter + expected resolution in each direction). A
consumer that scans the two record sets and applies the join predicates above MUST produce these
results.

**Scenario A — both directions resolve (happy path).**

Given a plan record `index.md`:

```markdown
---
confer_id: auth-session-store-3f9a2c
---
# Planning — Auth
```

…and a confer render-record with matching gid:

```markdown
---
confer_id: auth-session-store-3f9a2c
plan: m1-auth
status: consensus
---
```

(and the plan's `id` is `m1-auth`). Expected resolution:

- **plan → confer:** `plan.confer_id` = `auth-session-store-3f9a2c` matches the confer's
  `confer_id` = `auth-session-store-3f9a2c` → resolves to that confer (status `consensus`). ✅
- **confer → plan:** `confer.plan` = `m1-auth` matches the plan's `id` = `m1-auth` → resolves back
  to the same plan. ✅
- **Round-trip closes:** starting from the plan, hop to the confer, then hop back via `plan:` — you
  land on the original plan. Both keys are the same gid family; the link is symmetric.

**Scenario B — dangling link degrades gracefully (no crash).**

Given a plan with a `confer_id` that points at a confer that does not exist (deleted, or never
written):

```markdown
---
confer_id: ghost-confer-000000
---
# Planning — Auth
```

Expected resolution:

- **plan → confer:** no confer record has `confer_id: ghost-confer-000000` → the match set is empty
  → the plan renders **without** a confer (treated exactly like `confer_id: ""`). No throw. ✅
- **confer → plan (symmetric):** a confer whose `plan:` points at a missing plan id likewise finds
  an empty match set → renders **without** the plan back-link. No throw. ✅
- **Solo plan:** `confer_id: ""` is the same empty-match state by construction → renders standalone.

Passing both scenarios proves the join is (A) bidirectional and symmetric on the shared gid and (B)
graceful under a dangling or empty link in either direction.

## Anchoring — `cites:` on milestones + the out-of-doc rule

These rules apply **iff the plan is anchored** (`index.md` frontmatter `source_of_truth`
non-empty, above). An unanchored plan (`""` or the field absent) skips this whole section —
today's behavior, unchanged. The rules themselves are **defined in the threadmill SKILL.md
"For planners" contract** (`skills/threadmill/SKILL.md`); this section documents only how they
land in the planning tier's files.

### `cites:` — milestone provenance (draft and final frontmatter)

- **Shape (decision 0602 cites-list):** a frontmatter **list** of free-form strings, each naming
  a section/anchor of the bound doc (`"§3.2 — session lifecycle"`) or a decision id
  (`"decision:0603-anchor-out-of-doc-default"`). A milestone may cite several sections.
- **Required iff anchored:** mandatory on every milestone draft under `areas/<area>/milestones/`
  when `source_of_truth` is non-empty; synthesis (P6) carries it through to the final
  `milestones/<id>-<slug>.md`. Unanchored plans omit it — every existing plan stays valid.
- **Parser-safe today:** `bootstrap-agents.mjs` parses flat frontmatter lists (`- ` items or
  inline `[...]`) and ignores unknown keys — `cites:` needs no tooling change.

### Out-of-doc work — the defer-to-backlog decision pattern (decision 0603)

Work a planner finds that is NOT traceable to the `source_of_truth` doc is **never a silent
milestone**; the decision queue is the only add-path:

- ONE decision file (schema above), `recommended: defer`, `status: to-confirm` — and planning
  proceeds **without** the out-of-doc work.
- On confirm-defer, the finding becomes a `<SAFE>/backlog/` ticket in the existing
  self-remediation shape (`skills/threadmill/references/remediation.md`) — never lost, never
  silently built.
- Claims about the source doc follow the no-guess rule (decision **0605 clause-marker**):
  verified-and-cited via `cites:`, or written `UNVERIFIED:` and queued as a decision. The
  enforcement wording and the sanity gate's citation spot-check live in the "For planners"
  contract — cite it, do not restate it.

## Resume

A fresh session that finds `<SAFE>/planning/index.md` reads it FIRST (STATUS, area states, next
step), then every `decisions/*.md`, then each area's drafts/artifacts — and continues with zero
re-discovery questions:

- Areas marked `planning` → re-dispatch their planner from the durable `areas/<area>/brief.md`
  (verbatim).
- New `to-confirm` decisions → batch review.
- All areas drafted + decisions resolved → synthesis (P6).

Because every artifact is a committed git blob on the run's coordination branch, reading the
resolved record — through `_safe`, plus the boot ritual's conditional fetch when the `safe.push`
mirror puts it on a remote too (`safe-protocol.md` → *Where the safe lives*) — guarantees the latest
state, and branch-switch/sleep/crash lose nothing. This is the *planning* resume;
`/threadmill-resume` is the *execution* resume — they key off different files (`index.md` vs
`agents/*.json` + `run.json`) and never collide.

## Lifecycle

`<SAFE>/planning/` survives on its own: the `threadmill` end-of-run ritual
(`references/safe-protocol.md`) deletes `agents/*`, `threads/*`, `checklist.md`, `run.json`, and
resolved escalations — but NOT `backlog/` and NOT `planning/`. The planning tier is the audit
trail of *why* the plan looks the way it does (decisions, rejected options, sketches), so it
persists like `backlog/`. Delete it deliberately when it's no longer useful; git history keeps the
record either way.
