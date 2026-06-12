# Traktor

A portable, project-agnostic **multi-agent orchestration framework** for Claude Code, shipped as plain skills (not a plugin, not a launcher app). Traktor is the **coordination layer**: it tells parallel agents *what* to work on and *how to talk to each other* — the part that worktree-launchers (conductor.build, paseo.sh) and the built-in Agent Teams don't provide.

## The metaphor

- **Traktor** — the main supervising session you chat with. It analyzes requirements, plans (or delegates planning), splits work across parallel workers so they don't collide, and dyryguje the orchestra. It never becomes a worker itself.
- **Peasants** (parobki) — the worker sessions/sub-agents that do the actual milestone/ticket work, each in its own isolated git worktree.

## One skill

Everything lives in a single self-contained skill, **`skills/traktor/`** — a `SKILL.md` core (always loaded) plus `references/` loaded on demand and real `bin/` helper scripts. It merges what used to be two skills (per-agent isolation/autonomy and cross-agent coordination) into one:

- **Per-agent isolation + autonomy** — project-agnostic, self-configuring (caches a project profile to `field.yml` in the repo root). Keeps the machine awake, isolates a worktree, bootstraps the stack, enforces a safe atomic-commit / push / promote protocol. Delegates worktree/plan/exec/wrap-up/debugging mechanics to the `superpowers:*` skills where they already do it well.
- **Cross-agent coordination — the Ledger** — a git-backed, per-project, committable, durable coordination record (`.ledger/` on the default branch): per-agent JSON presence files with a structured progress *beacon*, async threads, migration/serialized-resource locks, a discovered-ticket backlog, human escalations, a roadmap checklist. Defines the Traktor/Peasant protocol, two launch modes, and three status clocks.
- **Coordination safety (section 4)** — a "stuck or working?" decision tree over an exhaustive hang catalogue; deadlock detection + deterministic auto-break; liveness-based recovery of a lock held by a dead agent, guarded by a fencing token; and a default self-remediation loop (fix what you detect → file a ticket → escalate, documenting durable knowledge to the Brain).

The `references/` map: `field-yml-schema.md`, `ledger-protocol.md`, `peasant-comms.md`, `launch-modes.md`, `remediation.md`. The `bin/` scripts are portable Node (`ledger-run.mjs`, `ledger-write.mjs`, `bootstrap-agents.mjs`) — they run on macOS, Linux, and Windows with no extra dependencies.

Legacy note: runs created before the rename used `.agents-hub/` for the same record. The tooling detects it, warns, and offers a one-time migration (`node bin/ledger-write.mjs --migrate-legacy`) — never silently.

## Where it sits

```
L1  transport / UI        conductor.build, paseo.sh, Agent Teams  (launch + show sessions)
L2  coordination          ← TRAKTOR (what + how-they-talk)        ← this repo
L3  agent engine          Claude Code / Codex / OpenCode
```

Traktor runs **with or without** an L1 launcher. If paseo/conductor is present, Traktor can delegate launching + mobile to it and keep only the coordination role.

## Install (current: symlink into Claude Code skills)

This skill is the source of truth here. Symlink it into the user's global skills dir so Claude Code loads it everywhere:

```bash
ln -s "$PWD/skills/traktor" ~/.claude/skills/traktor
```

(`.claude/` is in many users' global gitignore, which is exactly why Traktor lives in its own repo rather than inside a consumer project.)

## Status

Work in progress. See `docs/` for the system design and the interactive demo.
