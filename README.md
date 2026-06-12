# Traktor

A portable, project-agnostic **multi-agent orchestration framework** for Claude Code, shipped as plain skills (not a plugin, not a launcher app). Traktor is the **coordination layer**: it tells parallel agents *what* to work on and *how to talk to each other* — the part that worktree-launchers (conductor.build, paseo.sh) and the built-in Agent Teams don't provide.

## The metaphor

- **Traktor** — the main supervising session you chat with. It analyzes requirements, plans (or delegates planning), splits work across parallel Peasants so they don't collide, and dyryguje the orchestra. It never becomes a Peasant itself.
- **Peasants** (parobki) — the agent sessions that do the actual milestone/ticket work, each in its own isolated git worktree.

## Three skills

The core is one self-contained skill, **`skills/traktor/`** — a `SKILL.md` (always loaded) plus `references/` loaded on demand and real `bin/` helper scripts:

- **Per-agent isolation + autonomy** — project-agnostic, self-configuring (caches a project profile to `field.yml` in the repo root). Keeps the machine awake, isolates a worktree, bootstraps the stack, enforces a safe atomic-commit / push / promote protocol. Delegates worktree/plan/exec/wrap-up/debugging mechanics to the `superpowers:*` skills where they already do it well.
- **Cross-agent coordination — the Ledger, two tiers.** The **beat tier** is local and off-git (`local_beats_dir`): one JSONL beat per agent per step (≤60s), inbox fast-lane files, the Traktor's own beats — minute-grade telemetry, watched by a file watcher, never committed. The **git tier** (`.ledger/` on the default branch) is the per-project, committable, durable record — per-agent JSON presence files (beacon, `epoch` incarnation fence, `resume` successor contract), `run.json` run metadata, async threads with one-liner messaging, fenced locks, backlog, human escalations, checklist — written at material transitions + a ≥10 min safety fold only.
- **Coordination safety** — a "stuck or working?" decision tree over an exhaustive hang catalogue; deadlock detection + deterministic auto-break; liveness-based lock recovery guarded by a fencing token; epoch-fenced resume (no zombie sessions); CAS Traktor succession; and a default self-remediation loop.

Two sibling command skills complete it:

- **`skills/traktor-resume/`** → `/traktor-resume` — one command that revives a fallen run after a machine restart, crash, or usage-limit re-login: classifies every agent live/suspect/dead from the beat tier + git, takes over as successor Traktor (CAS), and re-dispatches dead Peasants with compact resume briefs built from the Ledger alone (no dead-session context needed). Idempotent.
- **`skills/traktor-report/`** → `/traktor-report` — read-only status table (alive-dot, task, PR, status, needs-help, ETA, beat age, worktree size, diff, attention) from any session, no live Traktor needed.

The `references/` map: `field-yml-schema.md`, `ledger-protocol.md`, `peasant-comms.md`, `launch-modes.md`, `handoffs.md`, `remediation.md`. The `bin/` scripts are portable Node with no extra dependencies (`ledger-write.mjs`, `ledger-run.mjs`, `ledger-beat.mjs`, `ledger-table.mjs`, `bootstrap-agents.mjs`) — plus **`ledger-selftest.mjs`**: a 30-scenario PASS/FAIL drill (locks incl. fence monotonicity, messaging, epoch fence, CAS takeover, cross-machine races, legacy migration) you can run any time to verify the toolchain end-to-end.

Legacy note: runs created before the rename used `.agents-hub/` for the same record. The tooling detects it, warns, and offers a one-time migration (`node bin/ledger-write.mjs --migrate-legacy`) — never silently.

## Where it sits

```
L1  transport / UI        conductor.build, paseo.sh, Agent Teams  (launch + show sessions)
L2  coordination          ← TRAKTOR (what + how-they-talk)        ← this repo
L3  agent engine          Claude Code / Codex / OpenCode
```

Traktor runs **with or without** an L1 launcher. If paseo/conductor is present, Traktor can delegate launching + mobile to it and keep only the coordination role.

## Install (current: symlink into Claude Code skills)

This repo is the source of truth. Symlink all three skills into the user's global skills dir so Claude Code loads them everywhere:

```bash
ln -s "$PWD/skills/traktor"        ~/.claude/skills/traktor
ln -s "$PWD/skills/traktor-resume" ~/.claude/skills/traktor-resume
ln -s "$PWD/skills/traktor-report" ~/.claude/skills/traktor-report
```

All three symlinks matter: the command skills shell out to the sibling's scripts through the `traktor` symlink (`~/.claude/skills/traktor/bin/…`). Still plain skills — not a plugin.

(`.claude/` is in many users' global gitignore, which is exactly why Traktor lives in its own repo rather than inside a consumer project.)

## Status

Work in progress. See `docs/` for the system design and the interactive demo.
