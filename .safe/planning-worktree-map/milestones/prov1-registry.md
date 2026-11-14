---
id: prov1
slug: registry
owns:
  - skills/threadmill/bin/lib/wtmap/registry.mjs
  - skills/threadmill/bin/lib/wtmap/provenance/registry/**
depends_on: [inv1]
done_when: Running `node skills/threadmill/bin/worktree-map.mjs --selftest` exits 0 with `0 FAIL` while running the registry cases under `bin/lib/wtmap/provenance/registry/` on a temporary repository that has a linked worktree - among them that the registry directory and file are created owner-only and an append never widens their mode - and exits 1 after each of three single changes to `registry.mjs` - returning from an append before the sync, reporting a failed write as success, appending onto a torn last line without starting a new one.
out_of_scope:
  - The meaning of any field beyond the three envelope fields - provenance events belong to prov2 and prov3, action events to the actions area.
  - Compaction, rotation, rewriting or deleting lines - the file only grows in v1.
  - Surviving a re-clone or travelling to another machine - the confer disclaims both.
  - Rescue refs and archives - they are the actions area's, and the registry only ever names them.
  - The actions lock - actions creates, holds and releases it; this module only keeps its own names apart from it and never waits on it.
  - Any command-line verb, printing or exit code - this is a lib under bin-architecture section 2.
  - Finding interrupted operations or parked worktrees - those are folds over the reader, owned by act2 and act3.
expected_coordination:
  - inv1 ships the selftest runner, the fixture kit and the git runner this milestone's cases use, and its harness carries the inertness check over `bin/lib/wtmap/**`.
  - plan-actions journals through this module (actions thread A1, my T4, both settled) - envelope, promises, the shared directory and the `io` option are in `areas/provenance/artifacts/registry-and-provenance-shapes.md` section 1. `act2` depends on this milestone.
  - act2 puts its exclusive lock entry in the directory this module exports, under a name of its own. An append neither takes that lock nor waits for it, so `map` records while a `park` runs.
  - act2's cases pass their own failing `io` through the public append to prove nothing is removed when the journal write fails.
  - inv1 writes the registry paragraph of `references/worktree-map.md` from the shapes sketch, section 1; a deviation is a thread to the orchestrator.
---
## Scope
You own the one writer and reader of the worktree-map registry: an append-only JSON-lines file in a repository's common git dir, shared by every worktree of it. Provenance records and the actions journal both go through it. An append is whole or absent, serialized across processes by a guard of its own, synced before it returns, and every failure reaches the caller. Reading tells missing from unreadable and flags a torn line.

## Why this is its own milestone, early
The actions area cannot journal `prepared` before a removal (contract C2) until this exists, and
`prov2` and `prov3` both go through it. It waits only for `inv1`, which ships the runner its
`done_when` names. Milestone shape and sanity gate: `skills/threadmill/SKILL.md` -> "For planners".

## Engineering choices made at planning
- **Where.** `<common git dir>/threadmill/worktree-registry.jsonl` (the path from the confer,
  turn 1). One file per repository; never inside a worktree's own admin directory, which git
  deletes with the worktree. The module exports the directory for a repository and the names it
  reserves in it, so the actions lock sits beside the file without a second derivation and
  without a name clash. The first writer of either kind creates the directory.
- **Envelope.** Three fields: `v` and `ts`, stamped by the writer, and `kind`, given by the
  caller from a closed exported list (`provenance`, `action`). Everything else on a line belongs
  to the kind's owner and is carried untouched: actions' `op`, `phase`, `op_id` and payload,
  including the `parked` link of an `unpark` event. Both kinds carry `worktree_id` and `path` by
  convention; the writer does not enforce it (shapes sketch, section 1).
- **Serializing appends.** A short-lived guard of the registry's own, held for one append only:
  check the last byte, write, sync, release. It is not the actions lock and never waits on it. A
  guard whose holder is gone is broken; a guard whose holder is alive is waited for, with a
  bounded wait that ends in a thrown error, never in an unguarded write.
- **Durable by default.** Every append is synced before it returns; the directory too when the
  file was just created. An append may take several events and sync once.
- **Owner-only** (orchestrator update 6). The directory and the file are created owner-only, like
  the page and the archive: lines hold private paths and, under decision 0201's recommendation,
  prompt excerpts. An append never widens an existing mode.
- **Bounded lines.** A line above 1 MiB is refused before anything is written. Actions confirmed
  none of theirs comes near: long lists live in a file the event names.
- **Torn lines without bricking the file.** A crash or a full disk mid-append leaves a fragment.
  The next append must start on its own line, and every later read must still recognise that
  fragment as torn - not as a corrupt record. Any OTHER unparseable line raises. Without the
  first half one crash makes the registry unreadable for good; without the second a damaged
  `prepared` record could pass as noise.
- **Injectable I/O, public.** File I/O is an `io` option of the exported append and read
  (precedent: the `io` option of `lib/session-id.mjs`). It is part of the signature, not a test
  hook inside the module, so the actions cases can make their own journal write fail.
- **Mutations, and why here.** An append that lies lets `park` remove a directory with no
  `prepared` record on disk. That is where a bug in this area loses work, so the three mutations
  in `done_when` are required. A mutation that leaves the gate green is a finding to report.

## What the cases cover
The main clone and a linked worktree resolve to the same file; events round-trip in order with
the owner's fields untouched; an event without a known `kind` is refused; two processes
appending at once lose and interleave nothing; an append completes while a foreign lock entry
sits in the same directory; a fragment is flagged as torn before and after further appends; a
damaged complete line raises; an unreadable file raises and a missing one is "nothing recorded
yet"; a line with a newer `v` raises; an oversized line is refused with nothing written; an
injected write or sync failure is thrown and nothing is reported as written.

## Traps
- **Agent sandboxes mount `.git` read-only.** A refused write (EPERM) is thrown with its errno.
  It is never "recorded".
- **A full disk is the normal case for this tool.** ENOSPC in the middle of a line is exactly the
  torn-line scenario.
- **Two locks, one directory.** If the append guard and the actions lock ever share a name, a
  `map` blocks for the length of a `park`, or worse, breaks the actions lock as stale.
- **Existing gates.** `safe-selftest` S99 lists `bin/lib/*.mjs` non-recursively and does not see
  this file; inv1's harness checks inertness instead. S92b walks `bin/**` and does see it.
- **Do not import a bin.** The mkdir write-lock in `safe-write.mjs` is a pattern to learn from,
  not a module to import (`references/bin-architecture.md` section 1).
