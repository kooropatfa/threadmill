---
id: 20260808-0300-bootstrap-approvalgap-safe-worktree
title: "bootstrap reads approvals from cwd + safeDirName, not from the resolved record root"
status: fixed
type: defect
priority: medium
created: 2026-08-08T03:00:00Z
updated: 2026-09-11T06:25:47Z
tracked_by: "cs3"
fixed_by: "cs3"
triaged: "2026-09-11 · run clear-the-shelf wave 0 · re-checked on main@34a850f"
triage_evidence: "bootstrap-agents.mjs:202 joins `safeDirName` (= record.dir, a relative `.safe`, :103) against cwd — the SAFE_WORKTREE-resolved root is not used. Still open."
---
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

## Resolution — cs3, run clear-the-shelf (2026-09-11T06:25:47Z)

Fixed by `cs3` (commit `9b44f6f`), collected at `802fb9e`. Pinned by `S1d-cs3`. `approvalGap()` joins `safeRootAbs` — the resolved record root (`bootstrap-agents.mjs:106`) — instead of `cwd + safeDirName`; the `safeDirName` binding is gone with no dangling references. Red-before: `S1d-cs3` failed against the pre-change bin with `no approvals record at .safe/approvals/m40-approved.json` for an APPROVED milestone.
