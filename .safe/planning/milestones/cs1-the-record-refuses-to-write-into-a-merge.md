---
id: cs1
slug: the-record-refuses-to-write-into-a-merge
area: record-integrity
depends_on: []
owns:
  - skills/threadmill/bin/safe-write.mjs
  - skills/threadmill/references/launch-modes.md
done_when: A safe-write commit attempted while the coordination worktree has an in-progress merge (a MERGE_HEAD, or unmerged index paths) refuses loudly and commits nothing; --reply, --resolve, --redirect and --reopen each print a one-line receipt naming the thread; a sanctioned safe-write mode archives a COMPLETE predecessor run and opens a new one in a reused `_safe` while refusing when any agent is non-terminal; the first write on a run branch absent from the remote creates it instead of reporting the mirror unreachable; launch-modes.md's collection procedure merges in a throwaway worktree and fast-forwards `_safe`; S91 asserts the real --check-traktor behaviour — each pinned by a safe-selftest scenario that is red against main@34a850f's safe-write.mjs.
cites:
  - "backlog:20260911-0010-the-orchestrator-merges-inside-the-worktree-every-agent-writes-through (high)"
  - "backlog:20260911-1120-a-reused-safe-worktree-cannot-open-a-new-run (high)"
  - "backlog:20260911-1130-the-mirror-cannot-create-a-new-run-branch (high)"
  - "backlog:20260808-0600-safe-write-send-reply-silent-success"
  - "backlog:20260812-0200-code-review-remaining — the S91 --check-traktor item only"
  - "backlog:20260910-2230-tmpdir-differs-inside-and-outside-sandboxed-bash — one sentence in the dispatch brief template, sent by cs6"
---
## Scope

Close the data-integrity window on the record and the gap that forces every run to open by hand.

- **The merge window (high).** The orchestrator collects by `git merge` inside `_safe`, the worktree
  every Peasant's `safe-write` commits through; the write-lock serialises writers but knows nothing of
  a merge started outside it. Make `safe-write` refuse — inside the lock, before staging — when the
  worktree has a MERGE_HEAD (also CHERRY_PICK_HEAD / REBASE_HEAD) or unmerged paths, with one line
  that names the state and what to do. Then move the procedure: `launch-modes.md` → *Collecting a
  milestone* merges in a throwaway worktree on the run branch, gates there, and `git merge --ff-only`s
  `_safe` — a fast-forward has no window. The ticket lists a third option (the orchestrator takes the
  write-lock for the merge); weigh it, but the refusal plus the ff procedure is the floor.
- **Opening a run (high).** `safe-write.mjs:386-418`'s base gate consults the classifier, and a record in
  `_safe` is always OWNED (`coordination-record`), so an explicit SAFE_BASE can never win over a
  FINISHED run's `run.json`. Add a sanctioned opener (Threadmill only) per the ticket's proposed fix.
  This run opened by hand for exactly this reason — see the wave-0 commit.
- **The mirror's first push (high).** `safe-write.mjs:1303-1305` fetches `<remote> <base>` before
  pushing and reads any fetch failure as "unreachable" — so a run branch that does not exist on the
  remote yet is never created, and every write soft-fails with the wrong diagnosis. Same path as the
  opener: opening a run must leave it mirrored. Wave 0 created `gh/run/clear-the-shelf` by hand.
- **Receipts.** `--send` prints `SENT <tid>`; the reply path returns no success handler. Give
  `--reply`, `--resolve`, `--redirect`, `--reopen` their receipt lines.
- **S91.** Its alias assertion compares `--check-threadmill` to itself; make it assert what
  `--check-traktor` actually does now.

Re-verify each item against the current bin FIRST; one already fixed is recorded with the commit that
fixed it, not re-done.

## Out of scope

- safe-write's reconcile ownPaths replay, migrate write-lock orphan and legacy-MIRROR hint — cs8's, in
  wave 2, after you release this file.
- Consolidating safe-write's local `beatsDir` / `resolveSafeDir` into `lib/` — cs8's.
- The classifier's rules (`safe-ownership.mjs`, decision 1001) — cs3 owns that file this wave.
- `bin/lib/**` — import it, never edit it.
- Any other reference document (cs4 has `handoffs.md`, cs6 has the reference shelf).

## Expected coordination

cs6 will thread you ONE sentence for the dispatch brief template in `launch-modes.md` (the `$TMPDIR`
line from 20260910-2230) — apply it verbatim or reply with a reason. `safe-selftest.mjs` is in nobody's
`owns`: append your scenarios as a suffixed block in a distinct region, never at the file tail, never
assert a total count (decision 1802). S91 is the ONE existing assertion you may edit.
