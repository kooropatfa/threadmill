---
id: 1505-orchestrator-record-location-lib-owner-after-rl1
area: orchestrator
raised_by: rl2 (threaded to threadmill)
created: 2026-09-09T23:40:00Z
status: confirmed
recommended: rl5-takes-the-lib-and-its-gate
chosen: rl5-takes-the-lib-and-its-gate
confirmed_by: threadmill (orchestrator ruling, wave 2 collection)
confirmed_at: 2026-09-09T23:40:00Z
affects_milestones: [rl5-intent-conformance-gate]
options:
  - key: rl5-takes-the-lib-and-its-gate
    label: `rl5` takes `bin/lib/record-location.mjs`, fixes the tier bug and gates it in the same hand
    tradeoff: "rl5 is the intent-conformance gate: its `done_when` already asserts the CLI → env → declaration → probe ladder in a fixture where all four disagree. The defect IS a ladder defect. Putting the fix and its assertion in one milestone is exactly the confer's locked principle — tests live with the behaviour they gate — and it avoids inventing a new milestone late in the run. rl5 is Wave 3, so the fix lands before the run PR. Recommended and ruled."
  - key: reopen-rl1
    label: Re-dispatch rl1 against a fresh branch
    tradeoff: "Cleanest by authorship — rl1 wrote the file and knows it. But rl1 is `done`, collected, and its worktree removed; reopening a completed milestone muddies the checklist and the resume contract, and the fix is one line whose real cost is the regression that proves it. Rejected as ceremony."
  - key: backlog-it
    label: Record it and let it ride to the backlog
    tradeoff: "Cheapest. But rl2 measured a live failure mode — an unhandled ENOENT inside `withLock` on a `.ledger`-only repo with `SAFE_WORKTREE` set — in the substrate five milestones now call. Shipping the run PR with a known crash path in the new shared lib would be this run repeating the defect class it exists to repair. Rejected."
---
## Decision
`skills/threadmill/bin/lib/record-location.mjs` has no live owner: rl1 finished and was collected.
rl2 then found a real defect in it. Who fixes it?

## What rl2 found, and verified by the orchestrator
`record-location.mjs:368` computes `const overridden = tier === "cli" || tier === "declaration";`
**after** the env tier has been promoted. So whenever `SAFE_WORKTREE` is exported — which every
Peasant brief in this run does — a `field.yml safe.dir` declaration is discarded. Reproduced live:

```
SAFE_WORKTREE=<legacy-only fixture> → {"ok":false,"tier":null,"root_tier":"env","declared":null,"err":"legacy-only"}
```

`declared: null` with a declaration present on disk is the tell. rl2 additionally measured the two
downstream shapes: on a `.ledger`-only repo the resolver could report `ok:true, dir:".safe"` for a
directory that does not exist (unhandled ENOENT from `mkdir` inside `withLock`), and on a
half-migrated repo it refuses where the declaration should have selected.

rl2 did the right thing three times over: it did **not** edit a file outside its `owns`; it added a
post-condition guard in its own bin (resolved dir must exist at write intent) that is unreachable
without a declaration, so parity is untouched; and it threaded the finding rather than burying it in
a report.

## The ruling
**rl5 takes `skills/threadmill/bin/lib/record-location.mjs`.** Its `done_when` already asserts the
four-tier ladder in a fixture where all four disagree — the defect is precisely a failure of that
ladder, so the milestone that proves the ladder is the milestone that owns it. rl5 must land the fix
**and** the assertion that fails without it; a green ladder assertion over the current code would be
another instance of §4.5.

## Note on the assertion rl2 already wrote
rl2's committed fixture (`areas/record-location/artifacts/rl2-safe-write-fixtures.mjs`, 72 PASS)
asserts case D1b **in its current wrong shape**, labelled RECORDED. rl5 flips it to the correct
expectation as part of the fix — do not silently leave a fixture that encodes the bug as intended.
