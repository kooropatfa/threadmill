---
id: cb2
slug: beat-tier-keyed-per-run
area: liveness
depends_on: []
owns:
  - skills/threadmill/bin/lib/beats-dir.mjs
done_when: Two runs of one repository resolve DIFFERENT beat dirs when each record declares its own, and the same dir when neither does — asserted in a fixture with two records of one repo, both directions — while every existing caller that passes no new option resolves byte-for-byte what it resolves today, proved by diffing the full resolver output against the pre-change implementation across the three checkouts rl6's conformance drill already covers.
cites:
  - "backlog:20260909-0100-beat-tier-keyed-on-repo-not-run"
  - "§8.2-7 — the panel was the only reader that never consulted run.json.local_beats_dir"
  - "decision:1704 — deferred at planning time; this milestone takes it"
---
## Scope

Give the beat tier a per-run answer. Every bin derives it from the **repo name** (`/tmp/claude/safe/<repo-slug>/`), so N concurrent runs of one repository write their beats — agent JSONL, `inbox-<id>.md`, `threadmill.jsonl` — into **one shared directory**. That is the beat-tier twin of the git-tier defect PR #39 fixed, and it is why `fc4` had to teach the archive route that a shared tier is not one run's to delete.

- **Back-compat is the hard requirement, not the fix.** Five bins call this lib today and a sixth
  (`cb1`) is being changed in the same wave. A caller that passes nothing must see today's behaviour
  exactly; the per-run answer arrives through the record, not through a new default.
- `run.json.local_beats_dir` already exists and four bins honour it — the machinery is there, the
  KEY is what is missing.
- `rl6`'s conformance drill (`.safe/planning/archive/v9-open-pr-repair/areas/record-location/artifacts/rl6-beats-dir-conformance.mjs`,
  29 assertions, measured non-vacuous at 24/5 on the pre-migration tree) is your regression net — run
  it, and keep it green.

## Out of scope

- Editing any bin. Five of them belong to other milestones or to nobody this wave; the lib is the
  single implementation and that is the point.
- `bin/lib/record-location.mjs` and `bin/lib/ownership.mjs` — different derivations, not yours.
- Migrating existing beat dirs on disk. New runs get the new answer; old dirs are garbage the
  `/tmp` wipe collects.
- The panel's discovery walk (`threadmill-panel.mjs`).

## Expected coordination

`cb1` changes `safe-beat.mjs` and `safe-run.mjs`, both callers — thread the option's shape before it
lands so neither of you assumes the other's. `safe-selftest.mjs` is in nobody's `owns`: suffixed
block, distinct region, no total asserted.
