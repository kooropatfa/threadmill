---
name: threadmill-parallel-planning
description: Use to turn a large, unstructured goal into a safe-ready plan (the milestone documents the threadmill skill's bootstrap consumes) when the PLANNING ITSELF should run as parallel cooperating agents — one Plan/Explore planner per research AREA (auth, payments, data, UI…), each drafting its milestones inside its own slice of the repo. This is the threadmill skill's "Regime 2 → Regime 3" path made parallel. Product decisions are recorded async to a durable queue (a recommended option + "to confirm") and never block a planner; the user reviews them in BATCH. Every decision, sketch and milestone is a committed file under <SAFE>/planning/ from the first moment — survives restart/sleep/crash/branch-switch. Triggers on "/threadmill-parallel-planning", "/traktor-parallel-planning", "/threadmill-pp", "/traktor-pp", "/t-pp", "parallel planning", "plan this in parallel", "zaplanuj równolegle", "rozpisz plan", "rozpisz to na milestone'y", "przygotuj plan dla threadmilla", "przygotuj plan dla traktora", "plan the milestones", "decompose this goal", "make this Seif-ready", "make this Ledger-ready", or a large goal handed to the threadmill skill that classifies as Regime 2 (large + unstructured). Hands off to the threadmill skill for execution.
---

# Threadmill parallel planning

**Runtime preflight:** read the `threadmill` skill's
`$THREADMILL_SKILL_ROOT/references/agent-runtime-adapters.md`, map vendor tool names and resolve the installed skill root
(`$THREADMILL_SKILL_ROOT`, §1 there) before P0. Parallel planners need `[cap:subagents]`; without
it, planning degrades to one agent working the areas sequentially, writing the same committed files.
On the `lite` contract tier (a small-context or weaker model) this skill does not run: plan with the
`threadmill` skill's single-agent path instead.

Turns a big, unstructured goal into a safe-ready roadmap — where the **planning** runs as
parallel cooperating agents, not just the build. This is the `threadmill` skill's **Regime 2 → Regime
3** bridge (`threadmill` skill, "Classifying the request"): it produces exactly the milestone
documents `bin/bootstrap-agents.mjs` consumes, then hands off to `threadmill` for execution. **This
file is the runbook only;** every mechanic — `.safe/` writes, git threads, escalations, the
Phase 0 boot ritual, the milestone contract + sanity gate — lives in the `threadmill` skill's
`references/`. The one thing this skill owns and defines is the `<SAFE>/planning/` subtree →
`references/planning-safe.md`. Tools are invoked from the detected Threadmill skill root, never
assumed to exist in the project repo.

**Two roles in a planning run** (mirrors Threadmill/Peasant, but for planning, and nobody is a safe
member):
- **Planning orchestrator** (`AGENT_ID=planner`) — the session the user chats with. Runs the
  intake, decomposes the goal into research AREAS, dispatches the parallel planners, relays
  cross-area threads, runs the batch review, synthesizes the final milestone set, and hands off to
  `threadmill`. Sole writer of `index.md` and the final `milestones/`.
- **Area planner** (`AGENT_ID=plan-<area>`) — an in-session agent (like a sub-peasant), one per
  area, that explores its slice of the repo and drafts its milestones. Owns its own
  `areas/<area>/` subtree. **Not** a safe member: no worktree, no execution boot ritual, no
  `agents/<id>.json`, no beats. Its durable output is files under `<SAFE>/planning/`.

## Hard boundary — read first

- This skill **plans; it does not execute.** It writes ONLY under `<SAFE>/planning/`. It never
  creates a worktree, never launches a Peasant, never writes `agents/<id>.json` or `run.json` —
  that is the `threadmill` skill's job (Regime 3), invoked at handoff (P7).
- **Resolve the record dir once — by asking the tool, never by probing.** Before staging anything:

  ```sh
  SAFE=$(node "$THREADMILL_SKILL_ROOT/bin/safe-resolve.mjs" --intent write --print dir) || exit 1
  ```

  Call the answer `<SAFE>`; all planning files live under `<SAFE>/planning/`. **Where the record
  lives is a fact the repo declares, not a property of whatever tree you happen to be standing in.**
  The bin resolves it through one gated ladder — CLI flag, then `SAFE_WORKTREE` / `SAFE_BRANCH`,
  then the repo's own `field.yml` (`safe.dir` names the record directory, `safe.branch` the
  coordination branch), and only when all three are absent does it probe the filesystem. Never
  re-implement that ladder inline: a `test -d` probe answers for the checkout you are standing in —
  on a partly-migrated repo, precisely where a dead `.ledger/` still sits — and silently answers
  `.safe` for a repo that has no record at all. At `write` intent a legacy-only repo is a **hard
  error**: the bin exits 4, prints no dir, and names the one-command `--migrate-legacy` fix, so the
  `|| exit 1` above is what stops a whole planning tree from being written into a dead record.
  `--intent read` is the diagnostics intent: it resolves a legacy dir and says so on stderr.
- **Durability is mandatory.** Every decision, sketch and milestone is a file under
  `<SAFE>/planning/`, committed via `safe-write.mjs --stage` the moment it exists — not `/tmp`,
  not chat memory, not a `waiting_for_human` status. The file is the source of truth; any UI
  (`AskUserQuestion`) is a convenience over it.
- **Planners never block on the user.** A product decision is recorded with a recommended option
  and the planner keeps going under that recommendation; the user resolves the queue in batch.
- **Planners are restricted to** `--stage` / `--send` / `--reply` / `--inbox`. Never `--beacon`,
  `--run`, `--claim`, `--block` (the last dies under a held lock anyway — `safe-write.mjs`).
- **One writer per file.** Each planner owns its `areas/<area>/` subtree and its own decision
  files; the orchestrator owns `index.md` and the final `milestones/`. Cross-area needs go through
  a git thread, never by editing another planner's files.

## Phase overview

```
P0   Preflight + boot      → cite threadmill Phase 0; identities; index.md exists? → RESUME, not re-plan
P1   Intake (inline)       → light Q&A for intent/constraints/non-goals + the source-of-truth doc
                             ("none" valid → unanchored); write index.md (committed)
P1.5 Confer-first (HARD)   → 2nd model bound? ASK-ONCE (enforced) → /threadmill-confer over the WHOLE
                             approach BEFORE decompose; CONSENSUS → stamp confer_id + review-ready;
                             LOOPING/ESCALATE → NOT review-ready. Decompose FROM the confer outcome.
P2   Decompose into AREAS  → 2-6 disjoint domains; charter + owns-hint each; write areas/<area>/brief.md
P3   Parallel planners     → one per area (Explore→Plan); drafts milestones + artifacts + decisions
P3b  Agent↔agent threads   → interface questions via --send/--reply, never --block
P4   Async decisions       → decisions/*.md + artifacts/ + milestone drafts, each --stage'd at once
P5   Batch review          → AskUserQuestion + preview; click → patch status:confirmed back to file
P6   Synthesis + finisher  → final milestones/<id>-<slug>.md; For-planners sanity gate; bootstrap-parser
                             lint; REQUIRED finisher: /simplify → /code-review before handoff
P7   Handoff to /threadmill   → bootstrap-agents.mjs <SAFE>/planning/milestones, then load threadmill (Regime 3)
```

## The runbook

### P0 — Preflight + boot

Run the **merged Phase 0 boot ritual** (`threadmill` skill, `$THREADMILL_SKILL_ROOT/references/safe-protocol.md`):
keep-awake, set the tab title (`[plan] <goal-slug>`), tooling preflight (verify
`$THREADMILL_SKILL_ROOT/bin/safe-write.mjs` is reachable), and `git fetch <remote> <base>`
FIRST so you read committed state, not a stale feature branch — **the fetch only when the record
can arrive from somewhere else** (the `safe.push` mirror is ON, or another clone/machine holds it);
with the mirror off, the default, the local coordination branch already IS the record. Identities: the orchestrator takes
`AGENT_ID=planner`, each planner `AGENT_ID=plan-<area>` — these are **planning-tier** identities,
not `agents/` members.

**Keep-awake is NOT skippable — start it before anything else, explicitly.** A planning run is
exactly as sleep-fragile as an execution run (parallel planner agents, cross-model confers, batch
reviews the user answers minutes later) — if the machine sleeps, every in-flight planner and the
confer loop die with it. "Cited via the boot ritual" has proven too weak in practice (real runs
skipped it), so it is spelled out here: BEFORE the fetch, start the keep-awake in the background
and don't spawn a second one —
```sh
# macOS (Linux: systemd-inhibit / gnome-session-inhibit per the threadmill `$THREADMILL_SKILL_ROOT/references/phases.md` → Phase 0)
pgrep -f "caffeinate -dims" >/dev/null && echo "caffeinate already running" \
  || { caffeinate -dims -t 28800 & echo "caffeinate started (pid $!, 8h cap)"; }
```
Kill it politely when planning hands off or aborts (same etiquette as the threadmill SKILL,
Phase 0).

**Resume check.** If `<SAFE>/planning/index.md` already exists on the run's coordination branch —
the branch the resolver above named, not the repository's default (`threadmill` skill,
`$THREADMILL_SKILL_ROOT/references/safe-protocol.md` → *Where the safe lives*) — this is a
**planning resume — do NOT re-plan.** Jump to the resume logic (below): read `index.md` →
`decisions/*.md` → each area's drafts, then continue where it stopped.

### P1 — Intake (inline)

A light inline Q&A (no `superpowers:brainstorming` — the family doesn't use it). Extract: the real
goal, hard constraints, explicit non-goals, a seed area decomposition, and confirm the async-batch
mode (planners proceed under a recommended option; the user reviews later). This is the **one**
upfront confirmation; everything after is autonomous. Write the distilled intent durably to
`<SAFE>/planning/index.md` via `safe-write.mjs --stage` **before launching anyone** — the
analog of the Threadmill's wave-0 handoff. `index.md` is STATUS-first (schema in
`references/planning-safe.md`).

**Commit granularity (one intake question).** Ask once, with `per-file` as the recommended
default, and stamp the answer onto `index.md` so every Peasant brief the run later dispatches
inherits one answer instead of each planner inventing its own: `commit_granularity: per-file |
per-unit` (schema + rationale: `$THREADMILL_SKILL_ROOT/references/field-yml-schema.md` → Commit
granularity). The default exists because a session killed mid-milestone leaves an uncommitted
worktree that merges to nothing, greenly — so the planning tier records the granularity at the
same moment it records the source-of-truth binding, and `threadmill` reads it at dispatch.

**Source-of-truth anchor (one intake question, decision 0601).** Ask which document this plan
binds to — the sprint doc / RFC / spec the milestones must trace back to. Offer the default from
field.yml `project.source_of_truth` when that key exists (field docs:
`$THREADMILL_SKILL_ROOT/references/field-yml-schema.md`); **"none" is a valid answer** (and the
effective answer when the field.yml key is absent and the user names nothing) → the plan is
**unanchored** and everything behaves exactly as today. Stamp the answer onto `index.md`'s
frontmatter scalar **`source_of_truth`**, beside `confer_id` and with the same graceful-empty
semantics (`""` = unanchored, first-class, never a crash; one scalar, the latest binding only, no
history — the `confer_id` precedent). The value is **opaque to tooling** — a URL, a repo file
path, or a Notion link; it is never fetched or parsed. A non-empty value switches on the
anchoring discipline downstream: `cites:` on milestone drafts, the out-of-doc defer-to-backlog
rule, and the `UNVERIFIED:` no-guess clause (P3/P4; field schema in
`references/planning-safe.md`).

### P1.5 — Confer-first over the whole approach (HARD gate, before decompose)

The approach is now formed (the distilled intent in `index.md`) but **not yet decomposed**. Before
splitting into areas, run **one** cross-model confer over the **entire approach** — a single
whole-approach confer, not one per area. This is a **hard phase**, not an optional aside: when a
second model is bound, the phase cannot skip it, and the decomposition (P2) is built **from the
confer's outcome**. This is the exact step a prior run skipped and lost cross-model review — so the
gate is enforced.

**The bound-second-model check + ASK-ONCE (ENFORCED / HARD).** A "second model" is a foreign AI
CLI available to confer with (probe with `node "$THREADMILL_SKILL_ROOT/bin/confer.mjs" --list-models
--cli <codex|agy> --json` — a non-empty list means one is bound). If none is bound, this phase is a
no-op: proceed to P2 and stamp `confer_id: ""` (the plan is made solo; empty is a first-class state,
never a crash — `references/planning-safe.md`). If a second model **is** bound:

- **ASK THE USER ONCE before firing it — this ask is mandatory and non-skippable.** Mirror the
  Threadmill SKILL's ask-once gate for inviting a cross-model review (`$THREADMILL_SKILL_ROOT/references/phases.md` → Phase 4,
  "Invite other models to review (ask on implement)": *"the agent asks rather than
  silently firing a foreign CLI, and never invites a model without consent"*). **Never silently
  spawn a foreign CLI.** Present the real choices (`confer.mjs --list-models`) and ask model +
  reasoning. The gate is **hard** (decision **0303 enforced**): the phase runs the ask every time a
  model is bound — it is not soft/skippable and no `field.yml` knob bypasses it. Declining the
  *invite* is a valid answer (proceed solo, stamp `confer_id: ""`); silently skipping the *ask* is
  not — that is the failure this gate exists to prevent.
- **On the user's OK:** open `/threadmill-confer` over the **whole approach** (decision **0302
  whole-approach-once**) — subject = the distilled intent / approach in `index.md`, `--with
  <chosen-cli> --model <chosen> --reasoning <chosen>`. **Cite the confer contract; do not restate
  it** — `/threadmill-confer` owns the turn-disciplined discussion, the consensus/looping/escalate
  outcomes, and the render-record (its `confer_id` + `plan` fields). This confer runs BEFORE
  decompose (decision **0301 before-decompose-p1.5**).

**Decompose FROM the confer's outcome.** The consensus (or the escalation notes) is an input to P2:
the agreed approach shapes the area split, the constraints it surfaced become locked constraints,
and any rejected direction is dropped before it becomes an area. P2 does not re-litigate what the
confer settled.

**Outcome → stamp (CONSENSUS) or hold (LOOPING/ESCALATE).** Read the confer's terminal status:

- **CONSENSUS** → stamp the confer's **gid** onto `index.md`'s frontmatter scalar `confer_id`
  (`mintGroupId(subject)` shape `<slug>-<6hex>`; f1 mints it, f2 documents the field). This is the
  **exact field name** `confer_id` from `references/planning-safe.md` — a single scalar, the
  latest/gating confer (decision **0202 single-latest**), the id alone (no path — decision **0201
  id-only**). Stamping a real `confer_id` marks the plan **review-ready** (the consensus IS the
  review-ready gate; the panel — f4 — computes the badge from this stamped field, so `pp` stamps
  `confer_id` only, never a `review_ready` boolean). The stamp is a normal orchestrator write to
  `index.md` via `safe-write.mjs --stage`.
- **LOOPING / ESCALATE (no consensus)** → **do NOT stamp a consensus that didn't happen.** Leave
  `confer_id: ""` (or unchanged) so the plan stays **not review-ready**, and surface the escalation
  to the user per the confer contract. The plan can still be decomposed and worked, but it does not
  claim a cross-model sign-off it never got.

This gate is HARD in the phase flow: with a bound model, P2 does not begin until the ASK-ONCE has
run and (on OK) the confer has reached a terminal outcome whose result is recorded on `index.md`.

### P2 — Decompose into research AREAS (not milestones)

Split the goal into **research areas** — coarse, disjoint domains of the repo/problem (2-6
typical). Areas are the unit of parallelism for *planning*; milestones are an *output*, not an
input. For each area record, in `index.md`: a one-line charter + an `owns` hint (the directory or
glob the planner should explore) → its **primary owns prefix**. Tell the planner to flag any glob
*outside* its prefix as a cross-area thread (so collisions surface early, not at synthesis). Write
each planner's brief to `<SAFE>/planning/areas/<area>/brief.md` (orchestrator is sole writer; it
is durable input, re-dispatchable verbatim on resume). This is **not** the milestone DAG — one
area may yield several milestones, and cross-area milestones are reconciled in synthesis (P6).

### P3 — Launch parallel planners (one per area)

Fan out with **`superpowers:subagent-driven-development`** (the family's fan-out skill). Per area,
dispatch an `Explore` agent (repo reconnaissance) feeding a `Plan` agent (drafts milestones) — or
a single `Plan` agent that explores-then-drafts for a small area. These are **in-session** planner
agents: no worktree, no execution boot ritual, not `agents/` members; their durable output is
files under `<SAFE>/planning/`. Dispatch each with the run's **model plan** planner model + effort
(`[cap:model_select]`/`[cap:effort_select]`; ask the plan first if none exists —
`$THREADMILL_SKILL_ROOT/references/models-and-effort.md`), and let planners propose a milestone's
`model:`/`effort:` override where a milestone is clearly harder than the rest.

Each planner gets a **brief** (template below) carrying: its charter + owns prefix; the distilled
intent + locked constraints from `index.md`; the **output contract** (milestone drafts under
`areas/<area>/milestones/`, any sketch under `areas/<area>/artifacts/`, one decision-queue entry
per product decision it hits); the **milestone shape** = the `threadmill` "For planners" contract *by
reference* (id, slug, ≤80-word scope, disjoint owns, depends_on DAG, testable done_when, ≥3
out_of_scope, optional expected_coordination) + the "Planners must NOT" rules; the **anchoring
rules** when the plan is anchored (`index.md` `source_of_truth` non-empty) — `cites:` on every
draft, the out-of-doc defer-to-backlog rule, the `UNVERIFIED:` no-guess clause, and the
`approval:` flag, all *by reference* to the same "For planners" contract; the **async-decision
rule** (P4); the **coordination rule** (P3b); the **durability rule** (the exact `--stage`
pattern). The brief **restricts the planner to** `--stage` / `--send` / `--reply` /
`--inbox` — never `--beacon` / `--run` / `--claim` / `--block`.

#### Area-planner brief template (paste into each dispatch)

```
You are the area planner `plan-<area>` in a parallel planning run. You are NOT a safe member —
no worktree, no agents/<id>.json, no beats. Your durable output is FILES under <SAFE>/planning/.

AREA CHARTER: <one line>
PRIMARY OWNS PREFIX: <glob, e.g. app/auth/**>  — explore here first; flag any glob OUTSIDE this
  prefix as a cross-area thread (do not silently claim it).
DISTILLED INTENT + CONSTRAINTS: <pasted from index.md>
SOURCE OF TRUTH: <index.md frontmatter `source_of_truth` verbatim; "" = unanchored → skip the
  ANCHORED-ONLY rules below (today's behavior)>

YOUR JOB:
1. Explore your slice of the repo. Understand what exists; reuse before inventing.
2. Draft milestones for your area in the threadmill "For planners" shape (cite that contract; do NOT
   redefine it): id, slug, ≤80-word scope under a `## Scope` heading (the real scope on the FIRST
   non-empty line under it — the bootstrap parser reads that line), owns globs disjoint WITHIN your
   area, depends_on (DAG), one-sentence testable done_when, ≥3 out_of_scope bullets, optional
   expected_coordination. Anchored plans: every draft also carries `cites:` (the "For planners"
   field — the source-doc sections / decision ids it implements), and a draft needing the product
   green-tick flags `approval: product` (the "For planners" `approval:` key, decision 0502 — you
   only ever flag/add a tier; the engineer approver escalates, never you). Write each to:
     <SAFE>/planning/areas/<area>/milestones/<id>-<slug>.md
3. ANCHORED-ONLY discipline — three "For planners" rules, BY REFERENCE (one-liners here; the
   threadmill "For planners" contract (`$THREADMILL_SKILL_ROOT/references/planning-contract.md`) is the definition — do NOT restate it):
   - `cites:` — every milestone draft traces to the source doc (or a confirmed decision id).
   - Out-of-doc → defer-to-backlog (decision 0603): work not traceable to the source doc is NEVER
     a silent milestone — ONE decision file, recommended: defer, keep planning WITHOUT it (P4).
   - No guessing (decision 0605): a claim about the source doc is verified-and-cited, or written
     `UNVERIFIED:` and queued as a decision — cite or mark, never recall.
4. For EVERY product decision (a choice that changes behavior / picks between incompatible
   approaches / needs the human): do NOT block, do NOT ping. Write ONE decision file (schema:
   references/planning-safe.md), pick a `recommended` option, set status: to-confirm, and KEEP
   PLANNING under that recommendation. The user reviews in batch later.
5. Sketches/mockups/diagrams a decision needs for review go to:
     <SAFE>/planning/areas/<area>/artifacts/<slug>.md  (referenced by the decision's `artifact:`)
6. Interface questions to a peer area → a git thread (P3b), NEVER --block.

DURABILITY (do this for EVERY file the moment it exists — write it locally, then):
  # <SAFE> is what the REPO declares, not what this tree happens to hold — ask the resolver,
  # never `test -d`. Exit 4 = the record is legacy-only and a write must not land in it.
  SAFE=$(node "$THREADMILL_SKILL_ROOT/bin/safe-resolve.mjs" --intent write --print dir) || exit 1
  AGENT_ID=plan-<area> node "$THREADMILL_SKILL_ROOT/bin/safe-write.mjs" \
    --stage "$SAFE/planning/<path>" \
    --edit-cmd "mkdir -p $SAFE/planning/<dir> && cp \"\$CALLER_CWD/<localfile>\" $SAFE/planning/<path>" \
    --message "planning(plan-<area>): <what>"

ALLOWED safe-write modes: --stage, --send, --reply, --inbox. NOTHING else.
Your returned summary is just a pointer — the committed files are the real output (a context reset
loses nothing).
```

### P3b — Agent↔agent coordination (git threads, non-blocking)

When planner A needs the *shape* of an interface owned by area B, open a durable git thread:

```sh
AGENT_ID=plan-auth node "$THREADMILL_SKILL_ROOT/bin/safe-write.mjs" \
  --send plan-payments --topic event-shape \
  --message "auth needs the post-payment event name+payload to scope its subscriber milestone — shape?"
```

**Never `--block`** — it dies under a held lock anyway, and a blocked planner stalls the fan-out.
No answer yet → record a *recommended assumption* as a decision-file entry ("assume event
`payment.succeeded {userId, amount}`; to confirm with plan-payments / user") and keep planning.
The orchestrator relays/answers cross-area threads where it can and surfaces genuinely
cross-cutting decisions into the queue.

### P4 — Async decisions + artifacts, durably

The heart of the skill, and the user's hard requirement: **everything is a committed file from the
first moment.** Each decision is its own file under `decisions/<NNNN>-<area>-<slug>.md` (sole
writer = the raising planner → no shared `decisions.md`, no write contention). The exact pattern
(planner writes locally, then stages — `--edit-cmd` runs in the `_safe` coordination worktree
(legacy `_ledger`) with `$CALLER_CWD` pointing back to the planner's cwd):

```sh
SAFE=$(node "$THREADMILL_SKILL_ROOT/bin/safe-resolve.mjs" --intent write --print dir) || exit 1
AGENT_ID=plan-auth node "$THREADMILL_SKILL_ROOT/bin/safe-write.mjs" \
  --stage "$SAFE/planning/decisions/0007-auth-session-store.md" \
  --edit-cmd "mkdir -p $SAFE/planning/decisions && cp \"\$CALLER_CWD/dec-0007.md\" $SAFE/planning/decisions/0007-auth-session-store.md" \
  --message "planning(plan-auth): decision 0007 — session store (recommend: Redis; to confirm)"
```

Artifacts → `areas/<area>/artifacts/`; milestone drafts → `areas/<area>/milestones/<id>-<slug>.md`
in the bootstrap-readable shape. Decision-file schema + the full layout: `references/planning-safe.md`.

**Out-of-doc findings on an anchored plan (decision 0603 — defer-to-backlog).** Work NOT
traceable to the `source_of_truth` doc is **never a silent milestone**: ONE decision file with
`recommended: defer`, and planning proceeds **without** it (the queue is the only add-path); on
confirm-defer it becomes a `<SAFE>/backlog/` ticket (full pattern + ticket shape:
`references/planning-safe.md` → Anchoring). Claims about the source doc follow the no-guess
rule (`UNVERIFIED:`, decision 0605) — the enforcement wording lives in the threadmill
"For planners" contract; cite it, do not restate it. Unanchored plans (`source_of_truth: ""`)
skip this paragraph entirely — today's behavior.

### P5 — Batch review with the user

When planners have drained their queues (or on user demand), the orchestrator scans
`decisions/*.md` for `status: to-confirm` and presents them in **batch** via `AskUserQuestion`:
one question per decision, options from the decision's `options:` list, the recommended option
first/preselected, and `preview` rendering the linked `artifact:` beside the options. A click
**only writes the answer back to the file** — `--stage` patches `status: confirmed`, `chosen`,
`confirmed_by`, `confirmed_at`. The file works without the UI: the user (or a teammate on GitHub)
can edit the markdown's `status:`/`chosen:` directly, and the orchestrator honors whatever the
file says on resume. `AskUserQuestion` is *one* way to set those fields, never the source of
truth. If a confirmed decision **contradicts** the planner's recommendation, re-open only the
milestones listed in its `affects_milestones:` and re-run the sanity gate on the whole set (cheap,
catches broken `depends_on` edges).

### P6 — Synthesis into safe-ready milestones

The orchestrator (inline for ≤4 areas; a dedicated `Plan` agent beyond) merges all
`areas/*/milestones/*.md` drafts into the final set: make `owns` globs **disjoint across the whole
set** (planners only guaranteed within-area disjointness), build the global `depends_on` DAG from
the cross-area threads + decisions, fold confirmed decisions into milestone scopes, drop
milestones a decision invalidated, and carry each draft's `cites:` through to its final milestone
(required iff the plan is anchored — `source_of_truth` non-empty). Run the **sanity gate** from
the `threadmill` "For planners" section — **cite it, do not restate it** (on an anchored plan its
citation-coverage point spot-checks `cites:` against the `source_of_truth` doc, decision 0605's
enforcement hook). Then **lint against the real
`bootstrap-agents.mjs` parser**: flat YAML frontmatter only (scalars, `- ` lists, inline `[...]`);
scope = the first non-empty line under `## Scope`. Write the final, gate-passing documents to
`<SAFE>/planning/milestones/<id>-<slug>.md`. **This directory holds ONLY the final milestones** —
`bootstrap-agents.mjs` parses the whole directory, so the area drafts under
`areas/*/milestones/` must stay out of it.

**Required finisher — `/simplify` → `/code-review` (pre-handoff, decision 0304).** Before the plan
leaves this skill, run the finisher over the synthesized planning output as a **required** step of
P6, not a suggestion: first **`/simplify`** (tighten the milestone set / planning files for reuse,
clarity, and altitude — remove redundancy, collapse near-duplicate milestones, keep the scope lines
lean), then **`/code-review`** (a correctness pass over the final `milestones/` — dangling
`depends_on`, overlapping `owns` globs, un-testable `done_when`, missing `out_of_scope`). Both run
**before** the P7 handoff; the plan does not proceed to `bootstrap-agents.mjs` until the finisher
has run and its findings are folded in (or explicitly dismissed). This is the finisher gate: a hard
pre-handoff checkpoint, in the same spirit as the For-planners sanity gate above.

### P7 — Handoff to /threadmill

Announce "plan is safe-ready," print the bootstrap command, and load the `threadmill` skill
(Regime 3 — it verifies disjointness + the DAG, runs bootstrap, creates `run.json` + the run
handoff, and launches Peasants by wave):

```sh
SAFE=$(node "$THREADMILL_SKILL_ROOT/bin/safe-resolve.mjs" --intent write --print dir) || exit 1
node "$THREADMILL_SKILL_ROOT/bin/bootstrap-agents.mjs" "$SAFE/planning/milestones"
```

This skill stops here. It creates no worktree, launches no Peasant, writes no `agents/<id>.json`
or `run.json`.

## Resume (planning, not execution)

A fresh session that finds `<SAFE>/planning/index.md` is a **planning resume** — read the safe,
never a dead session's memory; resume, never re-plan. Read in order: `index.md` (STATUS, area
states, next step) → every `decisions/*.md` (raised / to-confirm / confirmed) → each area's
`milestones/` drafts and `artifacts/`. From that committed state, reconstruct which areas are
drafted vs still planning, which decisions are confirmed vs open, and the next step — zero
re-discovery questions. Then continue: re-dispatch planners for areas still planning (their brief
is durable at `areas/<area>/brief.md`, re-dispatchable verbatim), present any new `to-confirm`
decisions in batch review, or proceed to synthesis. Reading the resolved record — the coordination
branch through `_safe`, plus the boot ritual's conditional fetch when the mirror puts it on a remote
too — guarantees the latest committed state; branch-switch/sleep/crash lose nothing.

**Distinction:** `/threadmill-resume` resumes *execution* (it keys off `agents/*.json` + `run.json`);
re-invoking this skill resumes *planning* (it keys off `<SAFE>/planning/index.md`). They don't
collide — one revives Peasants, the other revives planners.

## What this skill does NOT do

- **Does not execute** — no worktrees, no Peasants, no `agents/*.json`, no `run.json`. It produces
  milestone documents and stops; building them is the `threadmill` skill's job (Regime 3).
- **Does not block on the user** — a planner never sits in `waiting_for_human` as its primary
  record of a decision; the file is the record.
- **Does not keep decisions in chat or `/tmp`** — every decision, sketch and milestone is a
  committed file under `<SAFE>/planning/`. `AskUserQuestion` is a convenience over the files.
- **Does not redefine the milestone contract or the sanity gate** — it cites the `threadmill` "For
  planners" section. One source of truth.
- **Does not reimplement** the safe write path, git threads, escalations, or the boot ritual —
  all via `safe-write.mjs` and the `threadmill` references.
- **Does not edit another planner's area subtree or decision files** — cross-area needs go through
  git threads (the same one-writer-per-file invariant as Peasants).
- **Planner agents are not safe members** — in-session planning workers (like sub-peasants), not
  `agents/` entries; no execution boot ritual, no beats, no worktrees.
