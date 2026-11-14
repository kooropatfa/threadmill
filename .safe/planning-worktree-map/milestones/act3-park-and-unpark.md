---
id: act3
slug: park-and-unpark
owns:
  - skills/threadmill/bin/lib/wtmap/actions/park/**
depends_on: [act2, prov3]
done_when: `node skills/threadmill/bin/worktree-map.mjs --selftest` passes with every case and mutation listed under `## Gate`, whose cases live under `bin/lib/wtmap/actions/park/`.
out_of_scope:
  - Deleting or pruning rescue refs and archives - the tool never removes them in v1; `unpark` leaves them in place too.
  - Nested repositories, submodules, LFS, clean filters, sparse checkouts - refused with the reason shown (C1); support is deferred by the confer.
  - Finishing or rolling back an interrupted park - act4, through the three exports below.
  - A remote backup before parking - rejected by the confer: it blocks the purpose on a full disk.
  - `unpark` into a path that exists, or merging into a directory that is there - refused, never overwritten.
  - Rescuing directories git does not know, or work lost before this tool existed.
  - Choosing what to park - the page and the end-of-run command decide; this milestone only refuses or does.
expected_coordination:
  - act2 - the frame: dry run, `apply`, both re-checks on light reads, the lock, the journal order, the `run_end` check, the outcome shape. `park` plugs into the operation seam named in act2's handoff; do not edit act2's files.
  - act1 - refusal codes, event shapes, the predicate (which ignored roots are disposable rather than archived), the `parked` fold, and the one no-follow walker every walk here goes through. Our `unpark` `completed` payload `parked: { op_id, worktree_id, path }` is read by act1's `unparkLinks` fold. A new code or field is a thread to act1.
  - prov1 - the `parked` collector reads prov1's memoized repo-scope `registry` block; an error envelope makes that repository's `parked` an error block. "Unreadable means error" is tested in prov1.
  - prov2 - a parked entry's about text comes from prov2's join function (the events of the registry block, the worktree id, the moment it was parked); this milestone reads no provenance event itself. prov2 also reads the `ts` of our `park` `completed` line; changing it is a thread to prov2.
  - prov3 - each park row is read once with provenance and passed to prov3's recording function before `prepared` (provenance thread T8); a failure refuses that row `record-failed`, since the same unwritable registry would refuse `prepared` anyway. No carry-over call after `unpark`. Take the function's name by thread; do not read prov3's code.
  - inv1 - `refuseInsideWorkTree` and `writeStateFile` guard `archive_dir`; `archive_dir` and `policy.archive_max_bytes` arrive uninterpreted in `ctx.config`; fresh facts come from the light re-read. inv1's contract doc carries both keys and the re-clone limit; a deviation is a thread to the orchestrator.
  - act4 - consumes the three exports below, named in the handoff.
  - life1 - parks member worktrees and the record checkout through `plan -` and `apply <id>` with the `run_end` marker (verified by act2), and reads the rescue ref names from the JSON to verify the pin. A record checkout is a legal target and gets no special case here.
  - view2 - shows the `parked` entries and copies the `unpark <op_id>` line; the fields are those of the actions answer to view thread T6.
  - life2 - `/t-w`'s first run offers the owner's folder as `archive_dir` (decision 0302, withdrawn as engineering: `home-archive`).
---
## Scope

You own `park` and `unpark` (contracts C1, C2) and each repository's `parked` list. `park` pins HEAD, the staged content and the working files as separate rescue refs, copies what git cannot hold to the archive, verifies everything against an independent walk of the real directory, records provenance, journals `prepared`, then removes the directory and keeps the branch. `unpark` rebuilds the worktree from the pinned objects, never from where the branch points later.

## Why this is the milestone where work can be lost

Everything before it only reads or deletes what a tool rebuilds. Here a directory holding
uncommitted work disappears, and the only copies are what this code wrote a moment earlier. The
mutation campaign under `## Gate` is the price of that. Milestone shape and sanity gate:
`skills/threadmill/SKILL.md` -> "For planners". Contracts C1 and C2:
`.safe/confer/2026-11-13-2200-worktree-map-approach.md`. Ref and archive layout, event payloads:
`.safe/planning-worktree-map/areas/actions/artifacts/shapes.md`, sections 3-4.

## Settled for the agent (engineering choices, already made)

- **Three pins, plus one (C1).** Under `refs/wt-rescue/<worktree-id>/<utc>/`: `head` always (the
  full HEAD OID, clean and detached worktrees included); `index` when the staged tree differs
  from HEAD's; `worktree` (tracked plus untracked working files) when it differs from the staged
  tree; an omitted ref is recorded as `same_tree`. Added on the safe side: `reflog/<n>` for
  commits reachable only from the worktree's own HEAD reflog, which removing the worktree
  deletes. Refs are created, never overwritten.
- **Capture without touching the worktree.** Build trees from a private copy of the index -
  writing a tree from the real index updates its cache and so changes the worktree being
  checked. Commits use a fixed tool identity and no signing, so a repo with no user identity or
  with signing configured still parks.
- **Exact bytes.** Verification hashes the raw bytes on disk. A file whose stored blob differs
  from those bytes (line-ending normalization, any filter) refuses the park with
  `conversion-mismatch` and the path: never restore different bytes than were there.
- **Refused beyond C1's letter, on the safe side:** sparse checkout, per-worktree config or refs,
  index entries flagged skip-worktree, assume-unchanged or intent-to-add, and any entry that is
  not a regular file, directory or symlink. Each is per-worktree state `unpark` would not bring
  back.
- **The archive (decision 0302).** What git ignores and the predicate does not call disposable.
  `<archive dir>/<repo label>-<short repo id>/<worktree-id>/<utc>/files/<relative path>` plus
  `manifest.jsonl` (path, type, mode, size, sha256). The directory is the machine file's
  `archive_dir`, else the generic default `~/worktree-archive`; no machine-specific path in code.
  Before the first byte it must pass inv1's `refuseInsideWorkTree` (any git work tree, so a home
  directory under a dotfiles work tree refuses too). Directories are owner-only, the manifest is
  written through `writeStateFile`, each copied file is created exclusively and owner-only - a
  filesystem clone where the volume supports it, else a copy - and re-hashed after writing. It
  holds `.env` files and keys: the tool never prints their content.
- **Empty directories (code-review C15).** Git keeps no directory without a file, so a directory
  that git does not ignore and that holds no file at any depth is in no snapshot. The manifest
  lists each one as `type: dir` with its mode; a park with such directories and nothing else to
  archive still writes the manifest. `unpark` recreates them with their mode.
- **Size before copying.** Archive bytes above `policy.archive_max_bytes` (default 1 GiB, machine
  file) refuse with `archive-too-large` and the largest ignored roots in the data, so the owner
  sees what belongs on the allowlist. An archive that would leave its volume with less than
  1 GiB free refuses with `insufficient-space`. This disk is the one that was full.
- **Verification is independent (C2).** Walk the real directory through act1's walker, never
  following links. Every entry is captured (its bytes hash to the blob in the working snapshot,
  mode equal), archived (the copy re-hashes to the manifest and to the disk), an empty directory
  the manifest lists, inside a disposable root, or the worktree's `.git` file. Anything else, or
  anything unreadable, refuses the whole park.
- **Order.** Provenance read (`ctx.scan({ only: path })`, the one read of a park that is not
  light) -> pins and archive written and verified -> provenance recorded -> second fresh capture
  equal to the first (trees, HEAD, index, activity and path identity from a light re-read) ->
  `prepared` on disk -> removal through git's own worktree removal -> `completed`. The branch is
  never touched.
- **`unpark <op_id> [--to <path>] [--apply]`** shows first and acts only with `--apply`. The
  target must not exist (`target-exists`); default is the original path. It attaches to the
  branch only when the branch still points at the pinned HEAD and is checked out nowhere else;
  otherwise it checks out the pinned HEAD detached and says where the branch is now. Then it
  rebuilds the staged content and the working files as two separate steps, copies the archived
  files back and re-hashes them, recreates the listed empty directories, and prints the rebuild
  commands of the disposable roots. It
  journals `unpark` `completed` with the new worktree's id and path and
  `parked: { op_id, worktree_id, path }`. It never deletes and never overwrites; after a crash the
  entry is still parked and the output says to retry with `--to`.
- **`park <path>...`** builds the same request as a copied plan and runs the same dry run.
- **Three exports for act4**, named in the handoff: the restore path `unpark` uses (into a path
  that does not exist; rebuild staged and working content from the pins, copy the archive back,
  never overwrite); an injectable stop inside the removal, so act4's cases can interrupt a park at
  a chosen point; and the verification walk (a directory and a `prepared` record in, every entry
  not accounted for out), which act4's finish calls.
- **`parked` in the inventory.** A repo-scope collector over prov1's `registry` block and act1's
  fold. `repos[].parked`: op id, worktree id, original path, branch or detached, full HEAD,
  parked at, the ref prefix, the archive directory or none, the rebuild commands, the full
  `unpark <op_id>` command line from `ctx.entry`, and the about text from prov2's function. view1
  flattens the lists.
- **The park output says what survives what.** Rescue refs and the registry live in the repo's
  `.git`, so after a re-clone nothing can be unparked; the archive copies survive a re-clone, not
  the loss of the disk. By hand, without the tool: `git for-each-ref refs/wt-rescue/`, then
  `git worktree add <path> <ref>`; the archive is plain files.

## Traps

- **Staged-only content.** Stage A, edit to B, park: a snapshot of the working files alone holds
  B, and HEAD holds neither. That is why the index is its own pin (confer).
- **A second tree written from the same temporary index proves nothing.** It cannot see a file
  changed after it was read, a new ignored file, or a failed enumeration. The walk and the
  second capture replace it (confer).
- **A journal line does not protect objects from `gc`.** Only a ref does.
- **A detached record checkout** has no branch holding its commits; the `head` pin is the only
  thing keeping them. Assert it in the case, and life1 asserts it again from the JSON.
- **Git's forced worktree removal deletes untracked and ignored files.** It runs only after
  verification and the `prepared` line, never before.
- **Clones share blocks.** An archived clone costs no space, and removing the original frees
  none for those files. Sizes stay upper bounds.
- **The provenance read is the expensive one.** It is one path, once per parked row. If an
  end-of-run with many members measures slow, thread inv1 for a read of several paths at once;
  never record from a light row, which carries no provenance.

## Gate

Cases, on hermetic fixtures:

1. A worktree holding a staged-then-edited file, an untracked file, a deleted file, an ignored
   unlisted file and an allowlisted root is parked by `park` then `apply` - directory gone, branch
   untouched, rescue refs and archive in place - and `unpark --apply` restores HEAD, the staged
   diff, the working diff, the untracked list and the archived file byte for byte, while the root
   stays absent with its rebuild command printed.
2. A commit reachable only from a detached HEAD's reflog survives park and unpark.
3. `unpark` rebuilds from the pinned HEAD after the branch has moved, and refuses a `--to` path
   that exists with `target-exists`.
4. Each C1 refusal (unmerged index, operation in progress, locked worktree, nested repository,
   submodule, a path under LFS or a clean filter) and an unreadable file leave the directory
   byte-identical.
5. A file changed between the first and the second capture, and an injected journal failure,
   remove nothing.
6. An `archive_dir` inside a git work tree refuses the park before anything is written.
7. The repo's `parked` block lists the worktree with its recorded about text until it is
   unparked.
8. The park output states that rescue refs and the registry live in `.git`, so nothing can be
   unparked after a re-clone, while the archive copies survive.
9. A worktree whose only extra content is an empty untracked directory and a nested pair of empty
   directories parks without a refusal, its manifest lists the empty ones, and `unpark --apply`
   recreates them with their mode (C15).

Mutations - the gate exits 1 after each single change; run once by the building agent and listed
in its handoff. A mutation that leaves the gate green is a finding to report, not one to drop:

1. omitting the index pin when it differs from HEAD;
2. verifying only the git snapshots and not the archived and ignored entries;
3. skipping the second capture;
4. removing after the `prepared` append threw;
5. unparking from the branch tip instead of the pinned HEAD;
6. dropping the reflog-only commit pin;
7. counting an unreadable entry as accounted for.

## Cut

Pruning of refs and archives; support for submodules, nested repositories, LFS and filters; a
"pin only" command (lifecycle needs none: the pin is part of `park`); restoring into an existing
directory.
