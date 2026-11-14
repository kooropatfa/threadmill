---
id: inv3
slug: disk
owns:
  - skills/threadmill/bin/lib/wtmap/inventory/disk/**
depends_on: [act1]
done_when: `node skills/threadmill/bin/worktree-map.mjs --selftest` passes with every case listed under `## Gate`.
out_of_scope:
  - Deleting, planning or journaling anything - the lists are a request; act2 re-walks and revalidates every root under C3 before it deletes.
  - A walker, pattern language or C3 check of its own - act1's walker, matcher and predicate are the only ones, under act1's mutation campaign; this milestone sizes and lists.
  - A built-in pattern for what is rebuildable or discardable, Threadmill's own runtime files included - without an owner entry everything ignored is kept. The secret-like flag is a label on a file name, never a content read.
  - A promise of exact reclaim where the filesystem shares blocks between copies (APFS clones) - the figure is marked as an upper bound.
  - A size cache of its own - reuse reads only the last saved inventory, and `slim` and `park` never trust a reused size.
  - Sizing outside worktrees and unregistered directories (no `~/Library`, no tool caches, no git object store).
expected_coordination:
  - act1 - owns the walker (visitor-based, no-follow), the pure matcher, the allowlist loader (`ctx.config` and a repo path in, that repo's lists out) and the predicate (a worktree's whole candidate list in; per path the rule, kind, rebuild command, disposable or not, reason codes out). Fix the visitor's and the predicate's exact signatures with act1 by thread before either side builds; never re-derive a check it makes.
  - inv1 - plugs in through the collector seam (`disk` does not declare `light`, so no re-read walks the disk), takes the machine file as `ctx.config`, runs under `ctx.limiter`, reads `--fresh-sizes` from the context and the saved inventory through inv1's reader, and uses its fixture kit. A shape change is a thread to the orchestrator once inv1 is collected.
  - inv2 - the verdict reads `disk` by the documented shape (`files-outside-git`, the `slim` offer); no code is shared.
  - view - the disk strip and the "to rebuild" figure read `bytes_total`, `bytes_rebuildable`, `bytes_discard`, `upper_bound`, `measured_at` and the top-level `volumes`.
---

## Scope

You own what each worktree costs on disk and what in it git cannot rebuild: allocated size measured in one pass over act1's walker, the bytes behind every path act1's predicate marks disposable, everything else git ignores as kept files with secret-like names flagged, nested repositories found on the way, each repo's allowlist as act1 reads it, free space per volume, and reuse of unchanged sizes from the last saved inventory. Unreadable entries are errors, never zero bytes.

## Settled for the agent (engineering choices, already made)

- **Blocks**: `disk` per row (full reads only), `allowlist` per repo, `volumes` for the whole
  inventory. Shapes in the contract document from inv1 (planning sketch:
  `.safe/planning-worktree-map/areas/inventory/artifacts/inventory-contract.md`). `disk` runs for
  registered worktrees and unregistered directories alike.
- **One pass.** act1's walker visits each worktree once; the visitor sizes every entry (blocks
  allocated, hard links once by device and inode; the walker never follows a symlink) and hands
  each path to act1's matcher. The whole candidate list then goes to act1's predicate once per
  worktree. Measured on this machine: a 4.1 GB checkout with 55 thousand entries walks in about
  1.4 s; over 300 worktrees that is minutes, so progress goes to `ctx.err`.
- **What is ignored comes from git**, in batched calls per worktree, never from a pattern. The
  handoff states how many git processes a worktree costs.
- **What is disposable comes from act1 only.** Size exactly the paths the predicate marks
  disposable, under rebuildable or discard as it labels them. A path it refuses goes to
  `not_rebuildable` with its reason codes copied verbatim, and its content counts as kept. One
  copy of the rules means the map cannot promise space that `slim` will refuse to free.
- **A refused allowlist section** makes `repos[].allowlist` an error block and that repo's
  rebuildable and discard figures error blocks too; the row still shows its total size and its
  kept files, and the verdict keeps it. **No allowlist** is `allowlist: null`: nothing
  disposable, every ignored file kept.
- **Nested `.git` entries** met on the walk become `nested` (repository, worktree or submodule);
  a registered worktree nested inside another is not counted into its parent.
- **Kept files**: exact count and bytes, a capped sample of paths, and the names that look like
  secrets (`.env*`, key and certificate files) listed apart so the page can warn.
- **Volumes**: total and free bytes per volume the worktrees sit on, read in-process.
- **Size reuse.** The `disk` block records its basis (HEAD OID, index mtime, newest reflog entry)
  and `measured_at`. A scan reuses a row's block from the last saved inventory when that basis is
  unchanged and the saved verdict was neither `active` nor `unknown`; the block keeps its old
  `measured_at`. `--fresh-sizes` forces the walk. A missing or refused saved file means a walk,
  never an error. Sizes are for display: `slim` and `park` re-walk.
- No mutation campaign: this milestone only reads and counts. The deletion rules it displays are
  mutated where they live, in act1.

## Gate

Cases under `bin/lib/wtmap/inventory/disk/`, on fixtures:

1. The paths sized as rebuildable and as discard are exactly the paths act1's predicate marks
   disposable for the same worktree and allowlist; a force-added tracked file inside an
   allowlisted root takes the whole root out and the row carries the predicate's reason code.
2. With no allowlist nothing is rebuildable and every ignored file is kept.
3. A repo whose allowlist section act1 refuses gets an error block in place of its rebuildable
   figures.
4. Symlinks are not followed and hard links are counted once.
5. A nested worktree's bytes are left out of its parent and reported as nested.
6. An unreadable directory yields an `error` block instead of a size.
7. `volumes` carries total and free bytes for the fixture's volume.
8. The predicate's git calls run once per worktree, whatever the number of candidates.
9. After a saved inventory, an idle row whose HEAD, index and last reflog entry are unchanged
   keeps the saved block and its `measured_at` even after a file is added under it; a moved HEAD,
   a touched index, a new reflog entry, a saved verdict of `active`, and `--fresh-sizes` each
   force a walk.
