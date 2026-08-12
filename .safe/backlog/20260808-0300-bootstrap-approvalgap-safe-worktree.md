id: bk-approvalgap-safe-worktree
slug: bootstrap-approvalgap-safe-worktree
scope: bootstrap-agents.mjs builds the approvals path from safeDirName relative to
  process.cwd(), so when SAFE_WORKTREE points the record elsewhere the approvals lookup
  reads the wrong directory and reports spurious UNAPPROVED for milestones that ARE approved.
owns:
  - skills/threadmill/bin/bootstrap-agents.mjs
done_when: With SAFE_WORKTREE set to a record outside cwd, bootstrap reports the real approval
  state (no spurious UNAPPROVED), and a selftest scenario pins the SAFE_WORKTREE approvals path.
out_of_scope:
  - The ownership gate rb2 added (working as specified).
  - Approval record schema changes.
  - The ready-gate enforcement policy itself.
Repro: set SAFE_WORKTREE to a safe record outside the current working directory, run
  bootstrap-agents.mjs over a milestones dir whose approvals are all recorded ready —
  bootstrap prints UNAPPROVED lines anyway (see bootstrap-agents.mjs:131, `approvalGap`).
Proposed fix: resolve the approvals dir from the same root the record resolution already
  produced (the SAFE_WORKTREE-aware path), not from cwd + safeDirName.
Provenance: found by rb2 during the ownership-classifier milestone. Deliberately NOT fixed
  in-wave: it sits in rb2's owned file but outside its done_when, so fixing it would have been
  an unrelated behavior change mid-milestone. Correct call — filed instead.
