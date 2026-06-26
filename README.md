# Traktor 🚜

A portable, project-agnostic **multi-agent orchestration framework** for Claude Code, shipped as
plain skills (not a plugin, not a launcher app). You talk to one supervising agent — the
**Traktor** — and it drives a fleet of parallel **Peasants**, each in its own isolated git
worktree, all coordinating through a durable, committable record called **the Ledger**. Sessions
can crash, machines can sleep, usage limits can log you out — the run survives, because every fact
that matters lives in files and commits, not in any one session's context.

## What Traktor does

- **Orchestrates parallel agents on one repo** — one supervising Traktor drives a fleet of
  Peasants, each in its own isolated git worktree, split so they own disjoint files and never
  collide.
- **Survives anything** — crashes, sleep, usage-limit logouts. The run lives in the durable
  Ledger (files + commits), not in a session's context; `/traktor-resume` revives the whole run
  from one command.
- **Self-installs and pins itself** — once symlinked in, Traktor asks once to add a `TRAKTOR-META`
  meta-instruction to your global (and per-project) `CLAUDE.md`, so build/dev work routes through it
  every session and a local convention file can't silently displace it. Consented (decline and it
  never re-asks), idempotent, and fully reversible via `/traktor-uninstall`.
- **Commits as it goes** — every meaningful step is its own atomic commit (a revertible
  save-point), pushes only the feature branch, and gates promotion behind your explicit go-ahead.
- **Coordinates safely** — durable git-thread messaging, fenced locks with liveness recovery,
  deadlock auto-break, epoch-fenced resume, and a default self-remediation loop (fix what you
  detect, file tickets for the rest, escalate only product decisions).
- **Plans, reviews, recovers** — `/traktor-parallel-planning` turns a big goal into a Ledger-ready
  milestone set; `/traktor-confer` pressure-tests a decision against a foreign model;
  `/traktor-report` renders the live status table from any session.

## The metaphor

- **Traktor** — the main supervising session you chat with. It analyzes requirements, plans (or
  delegates planning), splits work across parallel Peasants so they don't collide, monitors them,
  breaks deadlocks, and conducts the orchestra. It never becomes a Peasant itself.
- **Peasants** (parobki) — the agent sessions that do the actual milestone/ticket work, each in its
  own isolated git worktree, each reporting its state every minute.

## How it works, in 60 seconds

1. You hand the Traktor a milestone-shaped plan (or ask it to print the **plan contract** so a
   planning session can produce one). Milestones own disjoint file globs and form a dependency DAG.
2. The Traktor creates the Ledger, launches wave 1 of Peasants (background agents, or
   paste-commands for your own terminals), and starts monitoring.
3. Every Peasant **beats** — one JSONL line per step (≤60s) into a local, off-git beat file — and
   publishes durable state to the git Ledger at material transitions (milestone done, PR opened,
   blocked, lock taken). A file watcher wakes the Traktor seconds after anything needs attention.
4. You watch one thing: the **status table**, rendered on every Traktor wakeup:

   ```
   run 2026-06-12-chat-platform · wave 2/3 · mode auto · ledger @ abc1234
   | dot | id | task          | pr/ms | status  | help | eta         | beat | commit | wt   | diff | exit | attn |
   | 🟢  | m3 | chat-api      | #42   | working | —    | 15:00/14:40 | 0:25 | 1m     | 312M | +84  | 0    | —    |
   | 🔴  | m5 | search-index  | —     | working?| ⚠    | —           | 18m  | 25m    | 290M | +12  | 1    | —    |
   ```

5. Something died? **One command revives the whole run**: `/traktor-resume` reads the Ledger,
   classifies every agent live/suspect/dead, takes over as successor Traktor, and re-dispatches the
   dead with compact resume briefs — no dead session's context needed.
6. When everything is verifiably green (milestones done, PRs merged, no open threads/locks), the
   Traktor asks once: *"Clean the Ledger?"* — and on your yes removes the run state in atomic
   commits. Git history keeps the full record.

## Commands

| Command | What it does |
|---|---|
| **`/traktor`** (or "be the traktor", "multi-agent run", "work on ticket X"…) | The core skill: single-agent isolated work or full orchestration — classify, plan, launch waves, monitor, recover. |
| **`/traktor-report`** | Read-only status table from ANY session with repo access. No live Traktor needed, writes nothing. |
| **`/traktor-resume`** | Revive a fallen run after a restart / crash / usage-limit re-login. Idempotent — when nothing is dead it just renders the table. Run inside a Peasant worktree to resume AS that Peasant. |
| **`/traktor-parallel-planning`** (or "zaplanuj równolegle", "rozpisz plan", "make this Ledger-ready"…) | Turn a large, unstructured goal into a Ledger-ready milestone set, with the *planning* itself run by parallel planner agents (one per area). Decisions are recorded async to a durable queue and reviewed in batch; every decision/sketch/milestone is a committed file under `.ledger/planning/`. Hands the finished plan to `/traktor` (Regime 3). |
| **`/traktor-confer`** (or "confer with codex", "have codex review the plan", "let various models discuss the solution"…) | Cross-model design review: you and a foreign CLI (Codex first; Gemini/Copilot/custom later) discuss a plan or solution **in turn** in the same worktree until you reach consensus — politely, fast, never looping forever (a deterministic productivity judge forces "summarize and decide", else escalates to you). It first **asks which model to collaborate with** (real choices read from the CLI, e.g. `gpt-5.5`, plus reasoning effort). The foreign model is read-only — it comments, never edits. Works standalone or as an opt-in plan-review hook. The whole discussion is off-git; only one outcome record is committed. |
| **`/traktor-uninstall`** (or "uninstall traktor", "odinstaluj traktora", "turn traktor off"…) | Reverse the self-install: remove the `TRAKTOR-META` meta-instruction block from your global `~/.claude/CLAUDE.md` and the current project's `.claude/CLAUDE.md` (idempotent, byte-for-byte safe), then print the symlink-teardown for the skills. Removes nothing else. |

Handy one-liners (all portable Node, zero dependencies, invoked from the skill install path):

```bash
# message an agent (works for you too — the user is a first-class sender):
AGENT_ID=user node ~/.claude/skills/traktor/bin/ledger-write.mjs --send m3 --topic question --message "ship it today?"

# read your inbox / reply / resolve:
node ~/.claude/skills/traktor/bin/ledger-write.mjs --inbox
node ~/.claude/skills/traktor/bin/ledger-write.mjs --reply <thread-id> --message "done" --resolve

# serialized resources (migrations etc.) — fenced, liveness-recovered:
node ~/.claude/skills/traktor/bin/ledger-write.mjs --acquire-lock migration --reason "add users table"
node ~/.claude/skills/traktor/bin/ledger-write.mjs --check-lock migration --fence 7   # before ANY DDL
node ~/.claude/skills/traktor/bin/ledger-write.mjs --release-lock migration

# render the status table / list dead agents, from anywhere:
node ~/.claude/skills/traktor/bin/ledger-table.mjs [--dead] [--json]

# cross-model discussion (off-git turns; one outcome record) — see /traktor-confer:
node ~/.claude/skills/traktor/bin/confer.mjs --status <confer-id>

# prove the whole toolchain works on this machine (46 PASS/FAIL scenarios):
node ~/.claude/skills/traktor/bin/ledger-selftest.mjs

# self-install / reverse traktor's "use the traktor skill" meta-instruction in a CLAUDE.md:
node ~/.claude/skills/traktor/bin/claude-md.mjs --check     ~/.claude/CLAUDE.md
node ~/.claude/skills/traktor/bin/claude-md.mjs --uninstall ~/.claude/CLAUDE.md   # or /traktor-uninstall

# one-time migration of a pre-rename run (.agents-hub/ → .ledger/):
node ~/.claude/skills/traktor/bin/ledger-write.mjs --migrate-legacy
```

## The Ledger — two tiers

- **Beat tier (local, off-git, minute-grade):** `/tmp/claude/ledger/<repo>/` — one JSONL beat per
  agent per step, `inbox-<id>.md` fast-lane messages (polled at every beat, ack'd), the Traktor's
  own `traktor.jsonl` (Peasants check its age — a stale Traktor gets flagged and pushed to your
  phone, not silently tolerated), and `confer/<id>.*` (a cross-model discussion's turns — see
  `/traktor-confer`). Watched by a file watcher; dies with the machine — which is fine, because a
  dead machine means everything on it is dead anyway.
- **Git tier (`.ledger/` on the default branch):** the per-project, committable, durable record
  that travels with the repo — per-agent presence files (status, beacon, **`epoch`** incarnation
  fence, **`resume`** successor contract), `run.json` run metadata, threads, fenced locks, backlog,
  human escalations, roadmap checklist. Written **only at material transitions + a ≥10 min safety
  fold** — never on a minute cadence (field-proven default-branch spam), and only through
  `bin/ledger-write.mjs`.

## Coordination safety

A "stuck or working?" decision tree over an exhaustive hang catalogue; deadlock detection with
deterministic auto-break; liveness-based lock recovery guarded by a monotonic fencing token;
**epoch-fenced resume** (a zombie session that wakes up next to its replacement gets refused, not
merged); **CAS Traktor succession** (two concurrent resumers can't both become the orchestrator);
validation-preserving push retries (a stale mutation is re-run and re-validated, never blindly
replayed); and a default self-remediation loop — agents fix what they detect, file Ledger-ready
tickets for the rest, and escalate only product decisions.

Beyond keeping a run healthy, Traktor can also pressure-test a *decision*: `/traktor-confer` runs a
turn-disciplined discussion between Claude and a foreign model (Codex first; Gemini/Copilot/custom
later) until they reach consensus — a deterministic productivity judge forces "summarize and decide"
or escalates to you, so it never loops forever. The whole exchange is off-git; only one outcome
record is committed.

The skill delegates to `superpowers:*` for worktrees, plan authoring, debugging, and branch
wrap-up; references: `field-yml-schema.md`, `ledger-protocol.md`, `peasant-comms.md`,
`launch-modes.md`, `handoffs.md`, `remediation.md`, `confer-protocol.md`.

Legacy note: runs created before the rename used `.agents-hub/` for the same record. The tooling
detects it, warns, and offers the one-time migration — never silently.

## Where it sits

```
L1  transport / UI        conductor.build, paseo.sh, Agent Teams  (launch + show sessions)
L2  coordination          ← TRAKTOR (what + how-they-talk)        ← this repo
L3  agent engine          Claude Code / Codex / OpenCode
```

Traktor runs **with or without** an L1 launcher. If paseo/conductor is present, Traktor can
delegate launching + mobile to it and keep only the coordination role.

## Install (symlinks into Claude Code skills)

This repo is the source of truth. Symlink all six skills into the user's global skills dir:

```bash
ln -s "$PWD/skills/traktor"                   ~/.claude/skills/traktor
ln -s "$PWD/skills/traktor-resume"            ~/.claude/skills/traktor-resume
ln -s "$PWD/skills/traktor-report"            ~/.claude/skills/traktor-report
ln -s "$PWD/skills/traktor-parallel-planning" ~/.claude/skills/traktor-parallel-planning
ln -s "$PWD/skills/traktor-confer"            ~/.claude/skills/traktor-confer
ln -s "$PWD/skills/traktor-uninstall"         ~/.claude/skills/traktor-uninstall
```

All the symlinks matter: the command skills shell out to the sibling's scripts through the
`traktor` symlink (`~/.claude/skills/traktor/bin/…`). Still plain skills — not a plugin.

**Forced self-install.** Once installed, traktor pins itself: on first run it **asks once** to add a
`TRAKTOR-META` meta-instruction to the top of your global `~/.claude/CLAUDE.md` (so every session
routes build/dev work through traktor), and per project it offers to add the same line to that
project's `.claude/CLAUDE.md` so a local convention file can't silently displace it. It's idempotent,
consented (decline and it never re-asks), and fully reversible — see Uninstall.

Verify the toolchain end-to-end any time: `node ~/.claude/skills/traktor/bin/ledger-selftest.mjs`
→ expect `46/46 PASS, 0 FAIL, 0 SKIP`.

## Uninstall

Run **`/traktor-uninstall`** (it speaks your language): it removes the `TRAKTOR-META` block from your
global and current-project CLAUDE.md via `bin/claude-md.mjs --uninstall` (byte-for-byte safe — the
rest of each file is untouched) and prints the `rm ~/.claude/skills/traktor*` symlink-teardown for
you to run. The source repo is never touched; re-symlink any time to reinstall.

## Status

Working and self-tested; evolving in the field. See `docs/` for the system design and the
interactive demo.
