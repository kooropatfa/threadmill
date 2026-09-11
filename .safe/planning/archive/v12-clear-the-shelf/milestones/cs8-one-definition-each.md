---
id: cs8
slug: one-definition-each
area: consolidation
depends_on:
  - cs1
  - cs3
  - cs4
owns:
  - skills/threadmill/bin/safe-write.mjs
  - skills/threadmill/bin/safe-ownership.mjs
  - skills/threadmill/bin/scr-audit.mjs
  - skills/threadmill/bin/lib/**
  - skills/threadmill/bin/panel-config.mjs
  - skills/threadmill/bin/safe-run.mjs
  - skills/threadmill/bin/confer.mjs
done_when: beatsDir, resolveSafeDir and the `.agent-session.md` identity parse each have ONE definition (in `bin/lib/` or `safe-ownership.mjs`) imported by every bin that needs it; panel-config's parallel schema is either gone or its parity gate is recorded in the ticket as the chosen single-source mechanism; and safe-write's reconcile ownPaths replay, migrate write-lock orphan and legacy-MIRROR hint are fixed — each pinned by a safe-selftest scenario, and the aggregate selftest exits 0.
cites:
  - "backlog:20260812-0100-finisher-deferred-consolidation"
  - "backlog:20260812-0200-code-review-remaining — the three safe-write items"
---
## Scope

Wave 2. Takes `safe-write.mjs` from cs1, `safe-ownership.mjs` from cs3 and `scr-audit.mjs` from cs4
once they are collected — start from the run branch AFTER those collections.

- **One definition each.** Triage on main@34a850f: `beatsDir` still has its own env-precedence copy in
  `safe-write.mjs:478` (the other three bins already delegate to `lib/beats-dir.mjs`); `resolveSafeDir`
  is defined twice (`safe-write.mjs:931`, `safe-ownership.mjs:90`); the identity parse is written three
  times (`scr-audit.mjs:377`, `safe-write.mjs:424`, `lib/ownership.mjs:183`). The duplicates have
  diverged before in ways that changed behaviour — diff them before merging them.
- **panel-config's schema.** cb3 kept two schemas under a parity gate ("one schema, two surfaces").
  Decide whether that gate IS the single source or the registry should go, and record the reason.
- **Three safe-write correctness items:** ownPaths is not refreshed after a reconcile re-run (a second
  reconcile can replay a thread message into a durable thread); the migrate path re-points
  `writeLockDir` only after the `git mv`, so a die() in between orphans the real lock for the 120s
  breaker; the legacy-record hard error names a migration that cannot fix a legacy MIRROR.

Re-verify each item FIRST.

## Out of scope

- `panel-metrics.mjs` and the panel (cs7's, then cs9's).
- The classifier's rules (decision 1001).
- Renaming the panel's internal wire id.
- Behaviour changes beyond the three named items — consolidation must be byte-for-byte neutral.

## Expected coordination

cs1, cs3 and cs4 are collected before you are dispatched — read their collection notes in the handoff
and any thread they left addressed to cs8 (cs1 in particular adds a run-opener mode and a merge-window
refusal to `safe-write.mjs`; consolidate around them, never over them). cs9 (wave 3) registers a new field.yml knob on both config surfaces after you — leave the registration
path obvious. `safe-selftest.mjs` is in nobody's `owns`: suffixed block, distinct region, never the
file tail, never a total count (decision 1802).
