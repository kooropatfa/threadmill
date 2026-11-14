---
id: inv3
slug: disk
owns:
  - skills/threadmill/bin/lib/wtmap/inventory/disk/**
depends_on: [inv1, act1]
done_when: Running `node skills/threadmill/bin/worktree-map.mjs --selftest` exits 0 with 0 FAIL, with fixture cases proving that the paths sized as rebuildable and as discard are exactly the paths `act1`'s predicate marks disposable for the same worktree and allowlist, so a force-added tracked file inside an allowlisted root takes the whole root out and the row carries the predicate's reason code; that with no allowlist nothing is rebuildable and every ignored file is kept; that a repo whose allowlist section `act1` refuses gets an error block in place of its rebuildable figures; that symlinks are not followed and hard links are counted once; that a nested worktree's bytes are left out of its parent and reported as nested; that an unreadable directory yields an `error` block instead of a size; and that `volumes` carries total and free bytes for the fixture's volume.
out_of_scope:
  - No deletion, no dry-run plan, no journal - the lists are a request; actions revalidates every root under C3 (real path through every ancestor, nested repositories, activity) before it deletes.
  - No pattern language and no C3 check of its own - allowlist roots and discard globs are expanded and judged only by `act1`'s predicate, which is under the actions area's mutation campaign; this milestone walks, sizes and lists.
  - No built-in pattern decides what is rebuildable or discardable, Threadmill's own runtime files included - without an owner entry everything ignored is kept. The secret-like flag is a label on a file name, never a policy and never a content read.
  - No external `du`, and no promise of exact reclaim where the filesystem shares blocks between copies (APFS clones) - the figure is marked as an upper bound.
  - No size cache, no incremental scan, no per-file listing beyond a capped sample (count and bytes stay exact).
  - No sizing outside worktrees and unregistered directories (no `~/Library`, no tool caches, no git object store).
expected_coordination:
  - inv1 - plugs in through the collector seam; takes the machine file as `ctx.config`; uses its fixture kit. A shape change is a thread to inv1, or to the orchestrator once inv1 is collected.
  - act1 - owns the allowlist as policy: its loader turns `ctx.config` and a repo path into that repo's lists, and its predicate (worktree root, lists and git runner in; per candidate path the rule, kind, rebuild command, disposable or not, reason codes out) is the only judgment of what may go. Open a thread with act1 for the exact signature before relying on it; never re-derive a check it makes.
  - inv2 - the verdict reads `disk` by the documented shape (`files-outside-git`, the `slim` offer); no code is shared.
  - view - the disk strip and the "to rebuild" figure read `bytes_total`, `bytes_rebuildable`, `bytes_discard`, `upper_bound` and the top-level `volumes`.
---

## Scope

Owns what each worktree costs on disk and what in it git cannot rebuild: allocated size measured in-process, the bytes behind every path `act1`'s predicate marks disposable (rebuildable roots with their rebuild command, discard matches apart), everything else git ignores as kept files with a capped listing and secret-like names flagged, nested repositories and worktrees found on the way, the repo's allowlist as `act1` reads it, and free space per volume. Unreadable entries are errors, never zero bytes.

## Settled for the agent (engineering choices, already made)

- **Blocks**: `disk` per row, `allowlist` per repo, `volumes` for the whole inventory. Shapes in
  the contract document from inv1 (planning sketch:
  `.safe/planning-worktree-map/areas/inventory/artifacts/inventory-contract.md`). `disk` runs for
  registered worktrees and for unregistered directories alike.
- **Size is measured in Node**, as blocks allocated, with hard links counted once by device and
  inode and symlinks never followed. `git` is the only external binary, so no `du`. Measured on
  this machine: a 4.1 GB checkout with 55 thousand entries walks in about 1.4 s. Over 300
  worktrees that is minutes, so bound the concurrency and report progress through `ctx.err`.
- **What is ignored comes from git**, never from a pattern.
- **What is disposable comes from `act1`, never from here.** Hand the predicate the worktree
  root, the repo's lists from `act1`'s loader and the git runner; size exactly the paths it
  marks disposable, under rebuildable or discard as it labels them. A path it refuses goes to
  `not_rebuildable` with its reason codes copied verbatim, and its content counts as kept. One
  copy of the rules means the map cannot promise space that `slim` will refuse to free.
- **A refused allowlist section** (the loader rejects a repo's entry) makes `repos[].allowlist`
  an error block and the rebuildable and discard figures of that repo's rows error blocks too:
  the row still shows its total size and its kept files, and the verdict keeps it.
- **No allowlist** for a repo is `allowlist: null`, nothing disposable, every ignored file kept.
- **Nested `.git` entries** met during the walk become `nested` (repository, worktree or
  submodule); a registered worktree nested inside another is not counted into its parent.
- **Kept files**: exact count and bytes, a capped sample of paths, and the names that look like
  secrets (`.env*`, key and certificate files) listed apart so the page can warn.
- **Volumes**: total and free bytes per volume the worktrees sit on, read in-process.
- No mutation campaign: this milestone only reads and counts. The deletion rules it displays are
  mutated where they live, in `act1`.
