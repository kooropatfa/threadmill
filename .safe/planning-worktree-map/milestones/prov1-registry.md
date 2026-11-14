---
id: prov1
slug: registry
owns:
  - skills/threadmill/bin/lib/wtmap/registry.mjs
  - skills/threadmill/bin/lib/wtmap/provenance/registry/**
depends_on: [inv1]
done_when: `node skills/threadmill/bin/worktree-map.mjs --selftest` passes with every case and mutation listed under `## Gate` in this document.
out_of_scope:
  - The meaning of any field beyond the three envelope fields - provenance events are prov2's and prov3's, action events act1's.
  - Compaction, rotation, rewriting or deleting lines - the file only grows in v1.
  - Rescue refs and archives - act3's; the registry only names them.
  - When the actions lock is taken, what it guards and its name - act2's; this milestone ships the primitive both locks use.
  - Any command-line verb, printing or exit code - this is a lib.
  - The `parked` and `interrupted` folds and collectors - act1's folds, act2's and act3's collectors, over the read this milestone memoizes.
expected_coordination:
  - inv1 - the identity function (common git dir and repository id), the git runner, `ctx.memo`, the selftest runner and the fixture kit come from there. Never derive a repository from `record-location.mjs` `repoPaths`: it falls back to the working directory.
  - inv1 writes the registry paragraph of `references/worktree-map.md` from the shapes sketch, section 1; a deviation is a thread to the orchestrator.
  - act2 takes its action lock through the exclusive-entry primitive exported here (no wait), under a name of its own in the exported directory, and appends journal lines through the writer. Its cases pass a failing `io` through the public append to prove nothing is removed when the journal write fails.
  - act2 (`interrupted`), act3 (`parked`), prov2 and prov3 take the `registry` block through the one exported function and never open the file. They do not re-test "unreadable means error, never empty" - that case lives here. act1's folds take its events as a plain argument.
  - Envelope, promises, the shared directory and the `io` option are in `areas/provenance/artifacts/registry-and-provenance-shapes.md`, section 1.
  - life2 - its documentation carries the same two lines as the held-lock error (the lock path with the holder, and the by-hand removal after checking that no such process runs); send it the wording by thread once the error text is fixed.
---
## Scope
You own the worktree-map registry: one append-only JSON-lines file per repository in its common git dir, shared by provenance records and the actions journal; its one writer and reader; one memoized read per repository per scan for every consumer; and the one exclusive-entry lock primitive that the append guard and the actions lock both use. An append is whole or absent and synced before it returns; every failure reaches the caller; unreadable is an error, never empty.

## Why this is its own milestone, early
The actions area cannot journal `prepared` before a removal (contract C2) until this exists, and
`prov2` and `prov3` both go through it. It waits only for `inv1`. Milestone shape and sanity gate:
`skills/threadmill/SKILL.md` -> "For planners".

## Engineering choices made at planning
- **Where.** `<common git dir>/threadmill/worktree-registry.jsonl` (confer, turn 1). One file per
  repository; never inside a worktree's own admin directory, which git deletes with the worktree.
  The module exports the directory for a repository and the names it reserves in it, so the
  actions lock sits beside the file without a second derivation and without a name clash. The
  first writer of either kind creates the directory.
- **Which repository.** The common git dir and the repository id come only from inv1's exported
  identity function. A path that is not inside a repository is refused; nothing falls back to
  the working directory.
- **Envelope.** Three fields: `v` and `ts`, stamped by the writer, and `kind`, given by the caller
  from a closed exported list (`provenance`, `action`). Everything else on a line belongs to the
  kind's owner and is carried untouched. Both kinds carry `worktree_id` and `path` by convention;
  the writer does not enforce it.
- **One lock primitive.** An exclusive-entry helper: create the entry exclusively with the
  holder's pid, host, start time and a token; release only an entry whose token is the caller's;
  reclaim only when the holder is provably dead (same host, and the process check answers "no
  such process"). Every other answer counts as held: EPERM from a sandbox, another host, an entry
  that cannot be read. It either waits, with a bound that ends in a thrown error and never in an
  unguarded write, or does not wait at all. The append guard uses it waiting, held for one append
  only (check the last byte, write, sync, release); act2's action lock uses it without waiting.
- **A stale entry can be cleared by hand.** Held stays held: the primitive never removes an entry
  it cannot prove dead. But a refusal as held, and the error that ends a wait, carry two lines:
  the lock path with what the entry says of its holder (host, pid, start time, or that it cannot
  be read), and the exact command that removes that entry, to run only after checking on that
  host that no such process runs. A crashed holder on another host, or one a sandbox answers with
  EPERM, otherwise blocks the repository for good.
- **Durable by default.** Every append is synced before it returns; the directory too when the
  file was just created. One append may take several events and sync once.
- **Owner-only.** The directory and the file are created owner-only: lines hold private paths and
  prompt excerpts (decision 0201). An append never widens an existing mode.
- **Bounded lines.** A line above 1 MiB is refused before anything is written. Long lists live in
  a file the event names.
- **Torn lines without bricking the file.** A crash or a full disk mid-append leaves a fragment.
  The next append starts on its own line, and every later read still recognises that fragment as
  torn, not as a corrupt record. Any OTHER unparseable line raises. Without the first half one
  crash makes the registry unreadable for good; without the second a damaged `prepared` record
  could pass as noise.
- **The registry, read once: the repo-scope `registry` block.** The events (torn lines flagged)
  or an error envelope, read once per repository per scan and kept in `ctx.memo`; a fresh scan
  reads the file again. Consumers take it through one exported function of `ctx` and a
  repository, never by reading another collector's output. A missing file is "nothing recorded
  yet"; an unreadable one is the error envelope for that repository only. In the printed and
  saved inventory the block keeps its status, file path and line counts and drops the events, so
  neither the saved inventory nor the page carries the journal.
- **Injectable I/O, public.** File I/O is an `io` option of the exported append, read and lock
  (precedent: the `io` option of `lib/session-id.mjs`). It is part of the signature, so the
  actions cases can make their own journal write fail.

## Gate
Cases, on a temporary repository with a linked worktree:
- the main clone and the linked worktree resolve to the same file; a path outside any repository
  is refused;
- the registry directory and file are created owner-only, and an append never widens their mode;
- events round-trip in order with the owner's fields untouched; an event without a known `kind`
  is refused;
- two processes appending at once lose and interleave nothing;
- an append completes while a foreign lock entry sits in the same directory;
- a fragment is flagged as torn before and after further appends; a damaged complete line
  raises; a line with a newer `v` raises; an oversized line is refused with nothing written;
- an injected write or sync failure is thrown and nothing is reported as written;
- the memoized read: two consumers in one scan cause one file read; a missing file reads as
  nothing recorded; an unreadable file gives that repository an error envelope and an error
  `registry` block while another repository's events are intact;
- the lock primitive: a second no-wait entry is refused as held; a waiting entry ends in a thrown
  error after its bound; release by a non-owner is refused; an entry whose holder is gone on this
  host is reclaimed by exactly one of two reclaimers; an entry whose holder answers EPERM, or
  that names another host, stays held;
- clearing a stale entry: for an entry naming another host, for one whose holder answers EPERM
  and for one that cannot be read, both the no-wait refusal and the error that ends a wait name
  the lock path, the holder's host, pid and start time as the entry records them, and the removal
  command; the entry is still there afterwards; running that command by hand lets the next entry
  succeed.

Mutations, each run once by the building agent and listed in its handoff; each must turn a case
red (one that leaves the gate green is a finding to report):
1. returning from an append before the sync;
2. reporting a failed write as success;
3. appending onto a torn last line without starting a new one;
4. counting an EPERM answer from the holder check as a dead holder.

An append that lies lets `park` remove a directory with no `prepared` record on disk, and a lock
reclaimed from a live holder lets two acting runs touch one repository. That is where a bug here
loses work.

## Traps
- **Agent sandboxes mount `.git` read-only.** A refused write (EPERM) is thrown with its errno. It
  is never "recorded".
- **A full disk is the normal case for this tool.** ENOSPC in the middle of a line is exactly the
  torn-line scenario.
- **Two locks, one directory.** If the append guard and the actions lock ever share a name, a
  `map` blocks for the length of a `park`, or worse, breaks the actions lock as stale.
- **Reclaiming is a race.** Two processes that both judged an entry dead must not both end up
  holding it.
- **Do not import a bin.** The mkdir write-lock in `safe-write.mjs` is a pattern to learn from,
  not a module to import (`references/bin-architecture.md` section 1).
