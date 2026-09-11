---
id: cb4
slug: the-last-loudness-and-the-stale-dispositions
area: record-location
depends_on: []
owns:
  - skills/threadmill/bin/confer.mjs
  - skills/threadmill/references/bin-architecture.md
done_when: `confer.mjs` on a legacy-only record names the record it resolved with the verbatim migrate hint, matching the six bins that already do, and `bin-architecture.md` §4.2's rows describe the implementation that is actually on `main` — asserted by a grep that the rows name `resolveRecordLocation` rather than the retired `probeRecordDirs` pair, plus S93's table carrying `confer.mjs` as `loud: true` with no surviving written reason for silence.
cites:
  - "thread:2026-09-10-2051 — fc2's three follow-ups; two of them are this milestone"
  - "backlog:20260910-0100 (fixed by fc2) — the loudness rule; confer.mjs was the bin it could not reach"
  - "§8.2-9 — bin-architecture.md's disposition table is the record of what was migrated"
---
## Scope

Two leftovers from `fc2`, both small and both about the record telling the truth. `confer.mjs` is the last read-intent bin still resolving a legacy record without naming it, and `bin-architecture.md` §4.2's settled rows now describe an implementation that no longer exists — `rl6` recorded them against `probeRecordDirs`/`probeRecordDirName`, which `fc2` retired for two of those bins.

- **`fc2` disproved the licence for silence.** Three bins carried `loud: false` with a written
  reason; `fc2` flipped them and deleted the reasons, which removes the argument the remaining two
  were leaning on. `cb1` takes `safe-run.mjs`; you take `confer.mjs`.
- **A disposition table that lies is worse than none.** Its whole purpose is to say what was migrated
  and what was justified in place. `rl6` filled it honestly against the tree it had; the tree moved.
  Correct the rows, keep the format `wc3` published, and do not mark settled anything you do not own.

## Out of scope

- `bin/safe-run.mjs` — `cb1`'s, the sixth bin of the same class.
- Re-litigating any disposition's DIRECTION. You are correcting what the rows *describe*, not
  deciding again what should have been migrated.
- `bin/lib/**` — import it, never edit it.
- The confer adapter's model/schema/role behaviour, all landed by `fc1`.

## Expected coordination

`cb1` lands the same loudness in `safe-run.mjs` — agree the sentence so the two bins print the same
thing, and say so in your report. `safe-selftest.mjs` is in nobody's `owns`: append a suffixed block
beside the confer region, never at the file tail, never assert a total.
