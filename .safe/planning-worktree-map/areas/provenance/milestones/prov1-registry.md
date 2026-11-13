---
id: prov1
slug: registry
owns:
  - skills/threadmill/bin/lib/wtmap/registry.mjs
  - skills/threadmill/bin/lib/wtmap/provenance/registry/**
depends_on: [inv1]
done_when: Running `node skills/threadmill/bin/worktree-map.mjs --selftest` exits 0 with `0 FAIL` while running the registry cases under `bin/lib/wtmap/provenance/registry/` on a temporary repository that has a linked worktree, and exits 1 after each of three single changes to `registry.mjs` - returning from an append before the sync, reporting a failed write as success, appending onto a torn last line without starting a new one.
out_of_scope:
  - The meaning of any field beyond the three envelope fields - provenance events belong to prov2 and prov3, action events to the actions area.
  - Compaction, rotation, rewriting or deleting lines - the file only grows in v1.
  - Surviving a re-clone or travelling to another machine - the confer disclaims both.
  - Rescue refs and archives - they are the actions area's, and the registry only ever names them.
  - Any command-line verb, printing or exit code - this is a lib under bin-architecture section 2.
  - Finding interrupted operations or parked worktrees - those are folds over the reader, owned by the actions area.
expected_coordination:
  - inv1 ships the selftest runner, the fixture kit and the git runner this milestone's cases use, and its harness carries the inertness check over `bin/lib/wtmap/**`.
  - plan-actions journals through this module (their thread A1, my thread T4) - the envelope and the writer promises are in `areas/provenance/artifacts/registry-and-provenance-shapes.md` section 1, and `act2` depends on this milestone.
  - If the orchestrator settles on one harness file per area instead of inventory's shared runner, this milestone gets its own harness file, loses `inv1` from `depends_on` and moves to wave 1 - the cases do not change.
---
## Scope
You own the one writer and reader of the worktree-map registry: an append-only JSON-lines file in a repository's common git dir, shared by every worktree of that repository. Provenance records and the actions journal both go through it. An append is whole or absent, serialized across processes, synced to disk before it returns, and a failure always reaches the caller. Reading tells missing from unreadable and flags a torn line instead of guessing.

## Why this is its own milestone, early
The actions area cannot journal `prepared` before a removal (contract C2) until this exists, and
`prov2` and `prov3` both go through it. It waits only for `inv1`, which ships the runner its
`done_when` names. Milestone shape and sanity gate: `skills/threadmill/SKILL.md` -> "For planners".

## Engineering choices made at planning
- **Where.** `<common git dir>/threadmill/worktree-registry.jsonl` (the path from the confer,
  turn 1). One file per repository; never inside a worktree's own admin directory, which git
  deletes with the worktree.
- **Envelope.** Three fields: `v` and `ts`, stamped by the writer, and `kind`, given by the
  caller. Everything else on a line belongs to the `kind`'s owner and is carried untouched
  (shapes sketch, section 1). This is what the actions area asked for in its thread A1: its
  `op`, `phase` and `op_id` stay its own.
- **Durable by default.** Every append is synced before it returns; the directory too when the
  file was just created. An append may take several events and sync once.
- **Torn lines without bricking the file.** A crash or a full disk mid-append leaves a fragment.
  The next append must start on its own line, and every later read must still recognise that
  fragment as torn - not as a corrupt record. Any OTHER unparseable line raises. Without the
  first half one crash makes the registry unreadable for good; without the second a damaged
  `prepared` record could pass as noise.
- **Testability.** File I/O is injectable (precedent: the `io` option of `lib/session-id.mjs`), so
  a case can fail a write and observe that the sync happens before the return.
- **Mutations, and why here.** An append that lies lets `park` remove a directory with no
  `prepared` record on disk. That is where a bug in this area loses work, so the three mutations
  in `done_when` are required. A mutation that leaves the gate green is a finding to report.

## What the cases cover
The main clone and a linked worktree resolve to the same file; events round-trip in order with
the owner's fields untouched; an event without `kind` is refused; two
processes appending at once lose and interleave nothing; a fragment is flagged as torn before and
after further appends; a damaged complete line raises; an unreadable file raises and a missing
one is "nothing recorded yet"; a line with a newer `v` raises; an injected write or sync failure
is thrown and nothing is reported as written.

## Traps
- **Agent sandboxes mount `.git` read-only.** A refused write (EPERM) is thrown with its errno.
  It is never "recorded".
- **A full disk is the normal case for this tool.** ENOSPC in the middle of a line is exactly the
  torn-line scenario.
- **Existing gates.** `safe-selftest` S99 lists `bin/lib/*.mjs` non-recursively and does not see
  this file; inv1's harness checks inertness instead. S92b walks `bin/**` and does see it.
- **Do not import a bin.** The mkdir write-lock in `safe-write.mjs` is a pattern to learn from,
  not a module to import (`references/bin-architecture.md` section 1).
