---
id: fc2
slug: record-resolution-loudness
area: record-location
depends_on: []
owns:
  - skills/threadmill/bin/safe-table.mjs
  - skills/threadmill/bin/safe-ownership.mjs
  - skills/threadmill/bin/scr-audit.mjs
  - skills/threadmill/bin/safe-beat.mjs
  - skills/threadmill/bin/panel-metrics.mjs
done_when: `safe-table.mjs` run from a directory whose checked-out branch carries a DIFFERENT record than the one `SAFE_WORKTREE`/`field.yml safe.dir` names reports the declared record and not the cwd's — proved by a fixture where the two disagree and the header names the run the declaration selects — and each of the five bins, run on a legacy-only repo at read intent, prints one line naming the legacy dir it resolved and the migrate hint, with the S93 conformance table's `loud: false` rows flipped to `loud: true` and their written reasons removed rather than left stale.
cites:
  - "backlog:20260909-2100-safe-table-ignores-declared-record-location — it honours neither SAFE_WORKTREE nor run.json"
  - "backlog:20260910-0100 — five read-intent bins resolve a legacy record without ever naming it"
  - "§4.3 — the silent legacy class; §8.1-5 corrects it to THREE sites, and safe-table is a fourth"
  - "§7.3 as superseded by the confer — read-only diagnostics may read legacy LOUDLY, and loudness is the half still owed"
  - "decision:1601 — the declared location and its precedence ladder"
---
## Scope

Finish the loudness half of the intent rule. `safe-table.mjs` derives everything from `git rev-parse --show-toplevel` against the caller's cwd and honours no declaration, so it reports on whichever branch the caller happens to stand in; and five read-intent bins resolve a legacy record without ever saying so. Route all six through `rl1`'s lib at read intent and make every legacy resolution name itself.

- **`safe-table.mjs` is the sharpest of the two.** The orchestrator of the previous run pointed it at
  the main clone and got a **complete, well-formed table of a 33-day-old completed run**, every row
  red. That reads as "your fleet is dead", not "you are looking at the wrong record" — it was caught
  only because the run name in the header was wrong. It is the run's own monitoring instrument.
- **The other five are quieter but they are the documented promise.** The confer's ruling was that
  read-only diagnostics *may* read legacy — **loudly**. `rl5` gated the current silence as deliberate
  (`loud: false` with a written reason that the gate fails without), which was the right way to ship
  an unfinished half. This milestone finishes it, so those reasons must GO, not rot.

## Out of scope

- Making any of these bins hard-error on legacy: they are read-intent by design and five of them are
  named in `safe-protocol.md` precisely so nobody "fixes" them into refusals.
- `bin/lib/**` — import it, never edit it (fc3 and fc1 have the same constraint).
- The beats-dir derivation's own contract, already asserted by `rl6`'s three-checkout conformance.
- `bin/threadmill-panel.mjs` (fc4's) and `bin/safe-write.mjs` (fc3's).

## Expected coordination

`safe-selftest.mjs` is shared under the decision-1802 waiver — append a suffixed block in the S93-S99
region and flip the existing table rows in place rather than duplicating them; never assert a total.
fc4 owns the panel; if its archive fix wants the declared location too, thread it.
