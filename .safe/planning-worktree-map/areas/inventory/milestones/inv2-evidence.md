---
id: inv2
slug: evidence
owns:
  - skills/threadmill/bin/lib/wtmap/inventory/git/**
  - skills/threadmill/bin/lib/wtmap/verdict.mjs
depends_on: [inv1]
done_when: Running `node skills/threadmill/bin/worktree-map.mjs --selftest` exits 0 with 0 FAIL, with fixture cases proving that a squash-merged branch reads `absorbed` and carries the base ref and both full OIDs while the same branch with one later commit does not; that a merged PR whose head OID differs from HEAD is not merged evidence; that rewriting the mtime of every reflog file leaves an idle worktree idle; that a scan leaves a stat-dirty index and the repo's object store byte-identical; that a failing git probe gives that row the state `unknown`; and that the verdict truth table holds one evidence row per state plus one per protection rule (main checkout, current session, active, probe error, record younger than its threshold).
out_of_scope:
  - No fetch, no push, no `gh` call, no network - base and remote facts are "last observed", and PR evidence exists only when a PR list file is passed in (otherwise `not-collected`, never "no PR").
  - No branch deletion and no "merged" claim from the ancestry of some base or from an old PR of the same branch name (C4) - `absorbed` enables nothing that `parkable` does not.
  - No sizes and no classification of ignored files (inv3); no "who started it" and no transcript reading (provenance) - a running session reaches the verdict as an activity signal their collector returns.
  - No `git cherry` patch count, no per-commit analysis, no overlap between worktrees (a v1 non-goal).
  - No LFS or clean-filter detection - the park refusal in actions is the authority, `blocked` is a forecast from what the scan sees for free.
  - No sentences - a reason is a code with data; the wording belongs to the view.
expected_coordination:
  - inv1 - plugs in through the collector seam and the verdict hook; the contract document and the schema validator are the spec. A field or reason-code change is a thread to inv1, or to the orchestrator once inv1 is collected.
  - inv3 - the verdict reads the `disk` block by its documented shape only and is tested on handcrafted evidence, so there is no build dependency on inv3.
  - provenance - their collector may return `activity_signals`; the engine merges them and the verdict treats them like any other signal.
  - actions - imports `isActive` from `verdict.mjs` and calls it on fresh evidence before touching anything; nobody re-derives "active".
  - decision 0101 sets the default of one policy number (`record_offer_after_days`); no code depends on which option wins.
---

## Scope

Owns what git knows about each worktree and the judgment over it: uncommitted and unmerged state, operations in progress, content-absorbed evidence bound to the chosen base ref and both full OIDs (C4), the remote copy as last observed, PR evidence from a supplied list, real last activity from the reflog entry itself, and `verdict.mjs` - a pure function from evidence to a state with reason codes, where any missing certainty means keep.

## Settled for the agent (engineering choices, already made)

- **Blocks**: `state`, `work`, `remote`, `pr`, `activity`, and the `verdict`. Shapes, the state
  table and the working list of reason codes: the contract document from inv1 (planning sketch:
  `.safe/planning-worktree-map/areas/inventory/artifacts/inventory-contract.md`).
- **Absorbed (C4).** `ahead == 0` is ancestry and is recorded as such. Otherwise the test is
  `tree(merge-tree(base, HEAD)) == tree(base)`, recorded with the base ref and both full OIDs,
  and it means "merging these exact revisions adds no content" - nothing more. A conflict is
  `adds_content: null`, not false. A stale base errs towards "not absorbed", which is the safe
  side; the row shows when the base was last observed.
- **`merge-tree` writes objects.** They go to a private temporary object directory outside every
  repo, with the repo's store as an alternate, removed before exit. A full disk there is an
  `error` block for that row, never "not absorbed".
- **Activity.** The newest of: the last HEAD reflog entry's own timestamp, the index, the last
  commit, the newest file among the uncommitted paths, and any signal another collector returned.
  Never the reflog file's mtime: `gc` rewrites them all at once. Every signal is kept with its
  source.
- **PR list.** The format is what `gh pr list --state all --json
  number,state,title,url,baseRefName,headRefName,headRefOid,mergedAt` prints. A malformed file is
  exit 2, not "no PRs". A PR counts as merged evidence only when its head OID is the current HEAD;
  otherwise it is shown as a PR of this branch name whose head differs.
- **Verdict.** Pure: evidence and policy in, `{ state, reasons, offers }` out, no I/O, no clock
  read (the scan time is part of the evidence). First match wins in the order of the state table.
  Thresholds come from the machine file's `policy`; defaults 3 days for "active" (the line the
  approved cleanup of 2026-11-13 used) and 30 days for records (decision 0101).
- No mutation campaign: the verdict proposes, it deletes nothing, and actions re-read everything
  before they act. The truth table in `done_when` is the gate.
