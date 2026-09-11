---
id: cs2
slug: the-table-reads-the-same-from-anywhere
area: observability
depends_on: []
owns:
  - skills/threadmill/bin/safe-table.mjs
done_when: safe-table rendered from inside a Peasant worktree of a run produces the same rows as the render from the coordination worktree (status, beat and heartbeat columns identical, the legend naming the run's real beats dir in both); every row carries the agent's newest non-estimated metrics point; the header never prints `undefined` and labels its sha by what it is — each pinned by a safe-selftest scenario that is red against main@34a850f's safe-table.mjs.
cites:
  - "backlog:20260811-0230-safe-table-stale-from-peasant-worktree"
  - "backlog:20260808-0400-safe-table-rows-carry-no-metrics"
  - "backlog:20260911-1100-safe-table-header-renders-undefined-wave"
---
## Scope

The status table is what the orchestrator's decision tree and every resume read first; make it tell
the same truth wherever it is run.

- **From a Peasant worktree.** The resume skill tells a Peasant to run `/threadmill-resume` from its own
  worktree, and from there the table paints live agents stale/dead — which can trigger spurious
  revivals. Find where the beat/heartbeat resolution diverges by cwd and make both renders identical.
- **Metrics on rows.** Rows carry no `metrics` field, so every consumer reading context fill off a row
  sees null — the panel's 75%/95% baton and banner have been inert since they shipped. Carry the newest
  real point; estimated zeros are excluded (an estimated zero is UNKNOWN — decision 1404).
- **The header.** `wave undefined/undefined` and a `safe @` sha that is not the tip — see 20260911-1100
  for both halves.

Re-verify each item against the current bin FIRST.

## Out of scope

- The dashboard's own row-first fill path and its series fallback (panel code is cs7's).
- `panel-metrics.mjs` and how fill is sourced off-model (cs7's).
- The silent-peasant decision tree's rules (`peasant-comms.md`).
- `safe-ownership.mjs` self-detection — correct as is (cs3 owns the file this wave).

## Expected coordination

cs7 changes what a metrics series row carries (`estimated` kept end to end) — thread cs7 for the row
shape before you depend on it. `safe-selftest.mjs` is in nobody's `owns`: append a suffixed block in a
distinct region, never at the file tail, never assert a total count (decision 1802).
