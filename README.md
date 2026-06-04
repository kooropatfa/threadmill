# Traktor

A portable, project-agnostic **multi-agent orchestration framework** for Claude Code, shipped as plain skills (not a plugin, not a launcher app). Traktor is the **coordination layer**: it tells parallel agents *what* to work on and *how to talk to each other* — the part that worktree-launchers (conductor.build, paseo.sh) and the built-in Agent Teams don't provide.

## The metaphor

- **Traktor** — the main supervising session you chat with. It analyzes requirements, plans (or delegates planning), splits work across parallel workers so they don't collide, and dyryguje the orchestra. It never becomes a worker itself.
- **Peasants** (parobki) — the worker sessions/sub-agents that do the actual milestone/ticket work, each in its own isolated git worktree.

## Two skills

- **`skills/parallel-work/`** — per-agent isolation + autonomy layer. Project-agnostic, self-configuring (caches a project profile to `.claude/parallel-work.json`). Keeps the machine awake, isolates a worktree, bootstraps the stack, enforces a safe atomic-commit / push / promote protocol. Delegates worktree/plan/exec/wrap-up mechanics to the `superpowers:*` skills where they already do it well.
- **`skills/multi-agent-hub/`** — cross-agent coordination via a git-backed `.agents-hub/` directory (per-agent JSON presence files, async threads, migration locks, human escalations, a roadmap checklist). Defines the Traktor/Peasant protocol, two launch modes, three status channels, and dead-peasant handling.

## Where it sits

```
L1  transport / UI        conductor.build, paseo.sh, Agent Teams  (launch + show sessions)
L2  coordination          ← TRAKTOR (what + how-they-talk)        ← this repo
L3  agent engine          Claude Code / Codex / OpenCode
```

Traktor runs **with or without** an L1 launcher. If paseo/conductor is present, Traktor can delegate launching + mobile to it and keep only the coordination role.

## Install (current: symlink into Claude Code skills)

These skills are the source of truth here. They are symlinked into the user's global skills dir so Claude Code loads them everywhere:

```bash
ln -s "$PWD/skills/parallel-work"  ~/.claude/skills/parallel-work
ln -s "$PWD/skills/multi-agent-hub" ~/.claude/skills/multi-agent-hub
```

(`.claude/` is in many users' global gitignore, which is exactly why Traktor lives in its own repo rather than inside a consumer project.)

First consumer: the `ejajowanie` project (9-milestone parallel build).

## Status

Work in progress. See `docs/` for the system design and the interactive demo.

Co dalej / backlog: see [`docs/TODO.md`](docs/TODO.md).
