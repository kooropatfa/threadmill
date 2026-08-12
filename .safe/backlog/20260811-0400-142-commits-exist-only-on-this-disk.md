id: bk-142-commits-no-remote-backup
slug: 142-commits-exist-only-on-this-disk
scope: 142 unique commits in the threadmill repo are unreachable from ANY ref on the `gh` remote —
  they exist only on this machine's disk. A disk failure, an aggressive prune, or a mistaken branch
  deletion loses them outright. This is not about the run in flight (repair/comprehensive IS pushed
  and safe); it is older work from several finished or paused efforts.
owns: []
done_when: Every branch holding commits unreachable from the remote has been either pushed to `gh`
  (as a plain backup ref — no PR implied) or consciously written off in the record with a reason.
out_of_scope:
  - The current run's branches — `repair/comprehensive` is pushed; its peasant branches are
    contained in it, so their commits are backed up even though the branch NAMES are local-only.
  - Deleting or pruning anything. Pushing is a backup, not a cleanup.
Measured 2026-08-11 (`git log --all --not --remotes=gh`): **142 unique commits**. Largest holders:
  threadmill-repairs-and-solutions 122 · m3/bootstrap-stamp and m4/protocol-enforcement 109 each ·
  m1/docs-contract and m2/pp-anchoring 99 each · planning/confer-plan-panel 93 ·
  integration/confer-plan-panel 84 · the f1-f5 confer-plan-panel series ~72-74 each ·
  integration/safe-brain-and-skill-fixes 59. They overlap heavily; 142 is the deduplicated total.
  58 local branches have no remote counterpart at all.
Why it was missed: the work LOOKS safe — 17+ refs hold it, `gc` will not touch it, and worktree
  removal does not delete branches. Every local signal says "fine". Only the question "is any of
  this anywhere else?" surfaces it, and nothing in the workflow asks that question.
Proposed: push the holders to `gh` as backup refs (no PRs), verify each push creates a NEW ref and
  overwrites nothing, then treat remote-reachability as a precondition before any future worktree
  or branch cleanup.
Provenance: raised by rd2b while WITHDRAWING its own worktree-cleanup recommendation — it noticed
  it had recommended cleanup without ever checking whether the work had a copy off this disk.
  The orchestrator re-measured with `--not --remotes` (rd2b's 59-commit figure counted one branch;
  the deduplicated cross-branch total is 142). Push policy here is `explicit-command`, so this
  needs the user's word.
