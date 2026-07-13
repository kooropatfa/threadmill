---
id: rc1
slug: merge-pr24-peasant-must-commit
depends_on: []
owns:
  - "skills/threadmill/SKILL.md"
  - "skills/threadmill/references/launch-modes.md"
done_when: `git log --oneline HEAD` in the milestone worktree shows the pr/24 merge commit (reaching repair/comprehensive is the orchestrator's collection merge — not the Peasant's to produce); `rg -n 'The peasant MUST commit' skills/threadmill/references/launch-modes.md` hits the anti-pattern section; `rg -n 'Every peasant brief MUST instruct it to commit' skills/threadmill/SKILL.md` hits the Regime-3 rule; safe-selftest exits 0 with 0 FAIL (never a hardcoded count — parallel merges move it).
cites:
  - "§4.3 — PR #24 fix/peasant-must-commit (MERGE)"
---

## Scope
Merge branch `pr/24` into the run branch `repair/comprehensive` — the "peasant MUST commit — never tell it not to" contract (launch-modes anti-pattern section with recovery-via-grep guidance + the SKILL.md Regime-3 one-line rule). Pre-verified clean: `git merge-tree $(git merge-base HEAD pr/24) HEAD pr/24` shows 0 conflict markers. After merging, verify both hunks landed verbatim and run the selftest. This lands FIRST so rc2/rc3 edit on top of the merged text, never against it.

## Out of scope
- PR #21 merge + verification (area B, safe-bins).
- PR #22 / scr completeness audit (area A, scr-save).
- Any rewording or extension of the merged text (rc2/rc3/rc4 do that, sequenced on this).
- The ledger→safe live-text sweep in these files (area D, D2).

## Expected coordination
None upstream — wave-eligible immediately (`depends_on: []`). Downstream: rc2, rc3, rc4 own the same two files; the strict rc1→rc2→rc3→rc4 chain serializes all same-file edits so no two live editors ever coexist (this is deliberate — flagged for the sanity-gate owns-disjointness check).
