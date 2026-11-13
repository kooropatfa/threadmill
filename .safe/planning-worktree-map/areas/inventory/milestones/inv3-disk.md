---
id: inv3
slug: disk
owns:
  - skills/threadmill/bin/lib/wtmap/inventory/disk/**
depends_on: [inv1]
done_when: Running `node skills/threadmill/bin/worktree-map.mjs --selftest` exits 0 with 0 FAIL, with fixture cases proving that an allowlisted root counts as rebuildable only when git ignores it and no tracked file lives under it (a force-added file inside takes the whole root out and the row says why); that with no allowlist nothing is rebuildable and every ignored file is kept; that discard-glob matches are sized apart from rebuildable roots; that symlinks are not followed and hard links are counted once; that a nested worktree's bytes are left out of its parent and reported as nested; and that an unreadable directory yields an `error` block instead of a size.
out_of_scope:
  - No deletion, no dry-run plan, no journal - the lists are a request; actions revalidates every root under C3 (real path through every ancestor, nested repositories, activity) before it deletes.
  - No built-in pattern decides what is rebuildable or discardable, Threadmill's own runtime files included - without an owner entry everything ignored is kept. The secret-like flag is a label on a file name, never a policy and never a content read.
  - No external `du`, and no promise of exact reclaim where the filesystem shares blocks between copies (APFS clones) - the figure is marked as an upper bound.
  - No size cache, no incremental scan, no per-file listing beyond a capped sample (count and bytes stay exact).
  - No sizing outside worktrees and unregistered directories (no `~/Library`, no tool caches, no git object store).
expected_coordination:
  - inv1 - plugs in through the collector seam; reads the allowlist through inv1's machine-file reader; uses its fixture kit. A shape change is a thread to inv1, or to the orchestrator once inv1 is collected.
  - actions - owns the allowlist as policy and has the last word at delete time; if they want this milestone's classification as a callable on a fresh walk rather than their own copy, they open a thread for its signature.
  - inv2 - the verdict reads `disk` by the documented shape (`files-outside-git`, the `slim` offer); no code is shared.
  - view - the disk strip and the "to rebuild" figure read `bytes_total`, `bytes_rebuildable`, `bytes_discard` and `upper_bound`.
---

## Scope

Owns what each worktree costs on disk and what in it git cannot rebuild: allocated size measured in-process, the split of git-ignored content into roots the owner allowlisted as rebuildable (ignored and without tracked descendants, each with its size and rebuild command), owner-authored discard globs sized separately, and everything else as kept files with a capped listing and secret-like names flagged, plus nested repositories and worktrees found on the way. Unreadable entries are errors, never zero bytes.

## Settled for the agent (engineering choices, already made)

- **Block**: `disk`, shape in the contract document from inv1 (planning sketch:
  `.safe/planning-worktree-map/areas/inventory/artifacts/inventory-contract.md`). It runs for
  registered worktrees and for unregistered directories alike.
- **Size is measured in Node**, as blocks allocated, with hard links counted once by device and
  inode and symlinks never followed. `git` is the only external binary, so no `du`. Measured on
  this machine: a 4.1 GB checkout with 55 thousand entries walks in about 1.4 s. Over 300
  worktrees that is minutes, so bound the concurrency and report progress through `ctx.err`.
- **What is ignored comes from git**, never from a pattern. An allowlist root is a path or glob
  relative to the worktree and may match several directories (`infra/**/.terraform/providers` -
  only `providers/` is disposable there; the backend pointer and workspace choice stay).
- **Two of C3's checks, both, per matched root**: git ignores it AND nothing tracked lives under
  it. Either one failing puts the root in `not_rebuildable` with the reason, and its content
  counts as kept. The map must not promise savings that `slim` will refuse.
- **Discard globs** (C3's explicit discard policy) are expanded to files and sized under their
  own key, labelled discard, with no rebuild command.
- **Nested `.git` entries** met during the walk become `nested` (repository, worktree or
  submodule); a registered worktree nested inside another is not counted into its parent.
- **Kept files**: exact count and bytes, a capped sample of paths, and the names that look like
  secrets (`.env*`, key and certificate files) listed apart so the page can warn.
- No mutation campaign: this milestone only reads and counts.
