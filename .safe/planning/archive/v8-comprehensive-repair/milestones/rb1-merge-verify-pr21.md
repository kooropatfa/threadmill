---
id: rb1
slug: merge-verify-pr21
depends_on: []
owns: []
done_when: The pr/21 merge commit (head 739ed0a) is reachable from the milestone branch handed to collection (the orchestrator's collection merge carries it onto repair/comprehensive — a Peasant cannot advance the run branch from its worktree) and, in the milestone worktree, `node skills/threadmill/bin/safe-selftest.mjs` exits 0 with 0 FAIL including a PASS line for S1b; a manual drill running bootstrap-agents.mjs from a half-migrated cwd (both .safe and .ledger present) with SAFE_WORKTREE pointing at a clean .safe-only root exits 0 and writes agents/ under that overridden root; and the same drill with SAFE_WORKTREE/LEDGER_WORKTREE/HUB_WORKTREE all unset exits non-zero on the half-migrated guard message.
cites:
  - "§4.1 — PR #21 merge + local verification of every claim"
---

## Scope
Merge branch `pr/21` (`fix/bootstrap-agents-safe-worktree`, head 739ed0a — SAFE_WORKTREE/LEDGER_WORKTREE/HUB_WORKTREE override in bootstrap-agents.mjs, S1 env adjustment + new S1b, docs/bugs writeup + audit JSON + artifact) into `repair/comprehensive`; `git merge-tree` confirms a clean merge. Then verify every §4.1 claim locally. Post-merge the selftest counts 64 checks — the spec's "62/62" was the PR-base count; the binding claims are zero FAIL, S1b PASS, the SAFE_WORKTREE rescue, and guard-still-bites, all drilled in done_when.

## Out of scope
- Any hand edit to bootstrap-agents.mjs beyond merge conflict resolution (rb2 owns follow-up edits).
- Any new selftest case (rb5 owns safe-selftest.mjs edits; S1b arrives via the merge itself).
- PR #22 and PR #24 (areas A and C respectively).
- The ownership classifier or any run.json handling (rb2).

## Expected coordination
This is the wave-1 gate for the area: rb2 (bootstrap edits) and rb5 (selftest edits) both `depends_on` rb1 because the merge commit touches those exact files — nobody edits them until the merge has landed and verified. `owns: []` is deliberate: a merge-only integration milestone with verification drills, not an editing milestone.
