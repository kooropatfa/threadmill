---
id: 20260911-1100-safe-table-header-renders-undefined-wave
title: "safe-table's header prints `wave undefined/undefined` and a `safe @` sha that is not the record's tip"
status: fixed
tracked_by: "cs2"
fixed_by: "cs2"
type: defect
priority: low
created: 2026-09-11T01:34:37Z
id_note: "the id's HHMM was assigned before the clock was read — `created` is the true time"
updated: 2026-09-11T07:15:07Z
origin: "run:clear-the-shelf · found by the orchestrator during /threadmill-resume of close-the-books"
---
# The table's header reads `undefined` on a normal, complete run

## Repro

On `run/close-the-books@2d666b7`, from the main checkout:

```sh
cd /Users/m/projects/threadmill-worktrees/_safe
node ~/.claude/skills/threadmill/bin/safe-table.mjs --dead
# run close-the-books · wave undefined/undefined · mode auto · pass ? · safe @ 5e26a10 · record …
```

- `wave undefined/undefined` — `close-the-books`' `run.json` carried `waves: { w1: [...] }`, which is
  NOT the canonical shape (`safe-protocol.md` → run.json: `{ current, total, members, launched }`), and
  `safe-table.mjs:434` interpolates `waves.current`/`waves.total` raw. Two halves: the orchestrator
  wrote a non-canonical record (clear-the-shelf's run.json uses the canonical shape), and the renderer
  prints `undefined` instead of saying the wave state is absent or malformed. A reader cannot tell
  "no wave state recorded" from "the renderer is broken".
- `safe @ 5e26a10` while the `_safe` HEAD was `2d666b7`. `5e26a10` is the last commit that touched
  `.safe/`; `2d666b7` (the handoff commit) touched only `docs/handoffs/`. If "the last record commit"
  is the intended meaning the label should say so; if it is meant to be the tip, it is wrong.

## Proposed fix

Render absent wave state as an explicit word (`wave —` or `wave (none recorded)`), never `undefined`;
derive `n/m` from `run.json.waves` when a current-wave field is absent. Label the sha by what it is.
Pin both with a safe-selftest scenario.

## Out of scope

- The `waves` schema in `run.json` itself.
- The row columns (the rest of cs2's milestone).
- The panel's own header.

## Resolution — cs2, run clear-the-shelf (2026-09-11T07:15:07Z)

Fixed by `cs2` (`3413c72`), collected at `b9cbe27`, pinned by `S85d-cs2`. Five `waves` shapes render a WORD, never `undefined`; a non-canonical shape says so and names what was wanted (the previous run's `{w1:[...]}` is that case); the `safe @` sha is labelled in all three states. Both halves of the ticket are closed — the record side by this run's canonical `run.json`, the renderer side here.
