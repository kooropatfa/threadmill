id: bk-migrate-orphans-untracked-in-partly-tracked-record
slug: migrate-orphans-untracked-files-in-a-partly-tracked-record
status: WITHDRAWN — the premise was FALSE. Kept as a record of the error, not as work.
scope: This ticket claimed that --migrate-legacy strands untracked files when a record is partly
  tracked, because `git mv` "moves only tracked files". THAT IS WRONG. `git mv <dir> <dest>`
  renames the WHOLE DIRECTORY on disk and updates the index for the tracked entries — untracked
  files travel with it.
CORRECTION (orchestrator, 2026-08-11): I filed this from reasoning and never tested it. rr0
  challenged the premise while implementing; I then ran the experiment I should have run first —
  a repo with 2 tracked + 1 untracked file under `.ledger/`, then `git mv .ledger .safe`:
  exit 0, `.ledger` gone, and the untracked file present at `.safe/threads/user-thread.md` with
  its content intact. The premise does not reproduce.
  What WAS real and remains fixed: the ALL-untracked case, where `git mv` refuses outright
  ("fatal: source directory is empty"). That fix (fs.renameSync fallback, b08d66d) was correct and
  necessary — it is a different failure and this ticket conflated the two.
Consequence I got wrong: I HELD the user-authorised `ejajowanie` migration on this premise,
  telling them their hand-written thread would be orphaned. It would not have been. The hold was
  still not wasted — the OTHER reason stands untouched: the same record lives in two checkouts
  (main repo 288 files + a `_ledger` coordination worktree 287), so a one-sided migration
  split-brains it. But I presented a false reason as the primary one.
What shipped anyway, and is worth keeping: rr0 added S79 (all-untracked) and S80 (mixed, incl. a
  nested untracked file) asserting on the FILESYSTEM as well as the remote — untracked files never
  reach a remote, so a remote-only assertion would score a lost file as a pass — plus a guard in
  safe-write.mjs that sweeps anything left under `<from>/` after the git mv and REFUSES to commit
  if the source dir still exists. The invariant is now enforced rather than incidental. So the
  wrong ticket produced a right test.
Lesson: I verified rd2b's claims and rr0's claims, but not my own. A premise about tool behaviour
  is a claim like any other — the cost of testing it here was one throwaway repo and thirty seconds.
