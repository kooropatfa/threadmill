---
id: 1504-orchestrator-ownership-lib-belongs-to-rl6
area: orchestrator
raised_by: rl1 (threaded to threadmill)
created: 2026-09-09T21:30:00Z
status: confirmed
recommended: rl6-owns-the-move
chosen: rl6-owns-the-move
confirmed_by: threadmill (orchestrator ruling, wave 1 collection)
confirmed_at: 2026-09-09T21:30:00Z
affects_milestones: [rl6-beats-dir-derivation-adoption, rl2-safe-write-declared-location, rl3-bootstrap-start-intent]
options:
  - key: rl6-owns-the-move
    label: `bin/lib/ownership.mjs` is rl6's to create, as part of the move it already owns
    tradeoff: "rl1 correctly refused to take it. `bin-architecture.md` §3.1 arranges the ownership predicate as a MOVE — the predicate goes to `bin/lib`, `safe-ownership.mjs` stays the CLI over it — and a move means editing `safe-ownership.mjs`. That file is rl6's (the /simplify fold gave rl6 `safe-ownership.mjs` and `scr-audit.mjs` precisely because rl6 is the every-existing-copy milestone). So the whole move sits inside one milestone's `owns`: one writer, no window in which two implementations exist. Recommended and ruled."
  - key: rl1-publishes-a-copy
    label: rl1 publishes `bin/lib/ownership.mjs` as a copy, callers switch later
    tradeoff: "This is what rl1 was asked for and correctly refused. The moment rl2/rl3 switched their imports there would be TWO live implementations of a correctness-critical classifier on the tree — exactly what decision 1001 ('shared-bin', LOCKED by confer a600899) makes unlawful and what wc3's §3.2 explicitly forbids. Rejected: it would have this run commit the very defect class it exists to repair."
  - key: leave-the-exception-standing
    label: Leave §3.4's named exception in place; no ownership lib this run
    tradeoff: "Cheapest. The three cross-bin import edges (`bootstrap-agents.mjs:33`, `safe-write.mjs:178`, and #43's `threadmill-panel.mjs`) stay as a documented, expiring exception. But `bin-architecture.md` §3.4 records them as expiring WITH an accountable milestone, and leaving them unexpired makes the policy document describe an intention rather than a state. Kept as the fallback only if rl6 finds the move unsafe mid-flight."
---
## Decision
`bin/lib/ownership.mjs` was in nobody's `owns`. Who creates it?

## What rl1 found
Working the lib extraction, rl1 hit the one predicate it could not take. `bin-architecture.md` §4.1
lists all three ownership-predicate edges as "rl1 publishes the lib" — but qualifies it with *"if the
lib does not take `bin/lib/ownership.mjs`"*. §3.1's arrangement is a **move**, and a move edits
`safe-ownership.mjs`, which rl1 does not own. Publishing a copy instead would put two live
implementations of the ownership classifier on the tree the moment a caller switched — §3.2 forbids
it and 1001 makes it unlawful.

rl1 stopped and threaded it rather than guessing. That is the correct behaviour and it is why the
one-writer rule holds here.

## The ruling
**rl6 takes `bin/lib/ownership.mjs`.** rl6 already owns `skills/threadmill/bin/safe-ownership.mjs`
and `skills/threadmill/bin/scr-audit.mjs` — both added to its `owns` during the `/simplify` finisher
for exactly this reason: it is the milestone accountable for every existing copy of a shared
derivation. Extracting the predicate into `bin/lib/ownership.mjs` and leaving `safe-ownership.mjs` as
the CLI over it is therefore a change entirely inside one milestone's globs. No copy ever exists; the
classifier has one implementation before and after.

rl1 has already published the die-free predicates rl6 needs (`probeRecordDirs()` /
`probeRecordDirName()`), so the move has its substrate.

## What this obliges
- rl6's dispatch brief carries this ruling and the added glob.
- `bin-architecture.md` §3.4's expiring exception is discharged by rl6, and rl6 records the
  disposition through wc3's published format rather than editing the policy document's verdicts.
- If rl6 finds the move genuinely unsafe mid-flight, the fallback is `leave-the-exception-standing`
  plus a backlog ticket — never a copy.
