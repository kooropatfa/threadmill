---
id: rr1
slug: identity-renames
depends_on:
  - rr0
owns:
  - skills/threadmill/bin/safe-write.mjs
  - skills/threadmill/bin/safe-beat.mjs
  - skills/threadmill/bin/safe-table.mjs
  - skills/threadmill/bin/traktor-panel.mjs
  - skills/threadmill/bin/safe-selftest.mjs
done_when: `git grep -n 'ledger(' skills/threadmill/bin` shows zero commit-prefix writes (all safe-write commit messages use `safe(<id>):`), the orchestrator beat file is written as `threadmill.jsonl` with `traktor.jsonl` still read (read-both, selftest case), `safe-beat.mjs` accepts `--check-threadmill` with `--check-traktor` as silent alias, `traktor-panel.mjs` is a one-line deprecation shim delegating to threadmill-panel.mjs, every die() path in safe-write exits non-zero (regression case for the 2026-07-14 exit-0 sighting), and the full selftest (incl. rr0 cases) stays green.
cites:
  - "confer:2026-08-06-2324-area-r-rebrand-approach — R1 identity renames"
  - "artifact:.safe/planning/areas/rebrand/artifacts/damage-inventory.md §Structural 2,5,10 + §Behavioral"
---
## Scope
Bin identity renames behind the rr0 substrate: commit prefixes `ledger(<id>):` → `safe(<id>):`; orchestrator beat identity `traktor.jsonl` → `threadmill.jsonl` (write-new read-both); `--check-traktor` → `--check-threadmill` (alias kept); `traktor-panel.mjs` reduced to a deprecation shim; fix the silent-exit die() class (every fatal path exits non-zero — repro from the 2026-07-14 takeover attempt) with a selftest regression. Also document (in the bin header) the `_safe` worktree git-dir `_ledger` re-registration ritual that rr4 executes machine-side.

## Out of scope
- Skill/reference prose (rr2), field.yml/claude-md (rr3), machine-side actions (rr4), shim removal (rr5).
- Renaming `ledger-*.mjs` symlinks — already removed by rd2a.
- Panel internal identifier sweep beyond traktor-panel.mjs (rr2 owns text; deeper refactor deferred to backlog).

## Expected coordination
Sequential after rr0 (same files — deliberate serialized chain, no races). rg2/rg4 (panel, waves 1-3) are long collected by this wave.
